import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'
import { hashSessionToken } from '../src/services/session'

vi.mock('../src/services/db', () => {
	const db = {
		user: { create: vi.fn(), findUnique: vi.fn() },
		session: { create: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn() },
		$transaction: vi.fn(),
	}
	db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db))
	return { prisma: db }
})

const request = supertest(app)
const credentials = { username: 'alice', email: 'alice@example.com', password: 'correct horse battery staple' }
const publicUser = { id: '019b0123-1234-7123-8123-012345678901', name: 'alice', email: credentials.email }

beforeEach(() => {
	vi.clearAllMocks()

	vi.mocked(prisma.user.create).mockImplementation(async (args) => {
		vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...publicUser, passwordHash: args.data.passwordHash })
		return publicUser as Awaited<ReturnType<typeof prisma.user.create>>
	})

	vi.mocked(prisma.session.create).mockImplementation(async (args) => {
		const session = { ...args.data, user: publicUser }

		vi.mocked(prisma.session.findUnique).mockResolvedValue(session as never)
		return session as Awaited<ReturnType<typeof prisma.session.create>>
	})

	vi.mocked(prisma.session.findUnique).mockResolvedValue(null)

	vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
})

const register = () => request.post('/api/auth/register').send(credentials)
const getCookie = (response: { headers: Record<string, unknown> }): string => {
	const cookies = response.headers['set-cookie'] as string[]
	return cookies[0].split(';')[0]
}

describe('Session authentication', () => {
	test('registers with a password hash, stores only a token hash, and attaches req.user', async () => {
		const response = await register()

		expect(response.status).toBe(201)
		expect(response.body).toEqual(publicUser)
		expect(response.headers['cache-control']).toBe('no-store')

		const cookie = getCookie(response)

		expect(response.headers['set-cookie'][0]).toContain('HttpOnly')
		expect(response.headers['set-cookie'][0]).toContain('SameSite=Lax')
		expect(response.headers['set-cookie'][0]).not.toContain('Max-Age')

		const data = vi.mocked(prisma.user.create).mock.calls[0][0].data

		expect(data.passwordHash).toMatch(/^scrypt\$/)
		expect(data.passwordHash).not.toContain(credentials.password)
		expect(prisma.session.create).toHaveBeenCalledWith({
			data: expect.objectContaining({ userId: publicUser.id, tokenHash: hashSessionToken(cookie.split('=')[1]) }),
		})

		const me = await request.get('/api/auth/me').set('Cookie', cookie)

		expect(me.status).toBe(200)
		expect(me.body).toEqual(publicUser)
	})

	test('logs in with normalized email and rotates the previous session', async () => {
		const registration = await register()
		const login = await request
			.post('/api/auth/login')
			.set('Cookie', getCookie(registration))
			.send({ email: ' ALICE@EXAMPLE.COM ', password: credentials.password })

		expect(login.status).toBe(200)
		expect(login.body).toEqual(publicUser)
		expect(getCookie(login)).not.toBe(getCookie(registration))
		expect(prisma.session.deleteMany).toHaveBeenCalledWith({
			where: {
				tokenHash: hashSessionToken(getCookie(registration).split('=')[1]),
			},
		})
	})

	test('rejects incorrect passwords without issuing a cookie', async () => {
		await register()

		const response = await request
			.post('/api/auth/login')
			.send({ email: credentials.email, password: 'wrong-password' })

		expect(response.status).toBe(401)
		expect(response.body).toEqual({ error: 'Invalid email or password' })
		expect(response.headers['set-cookie']).toBeUndefined()
	})

	test('rejects unknown accounts and legacy accounts without credentials', async () => {
		const unknown = await request.post('/api/auth/login').send(credentials)

		expect(unknown.status).toBe(401)

		vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...publicUser, passwordHash: null })

		const legacy = await request.post('/api/auth/login').send(credentials)

		expect(legacy.status).toBe(401)
	})

	test('rejects invalid registration and duplicate credentials', async () => {
		const invalid = await request.post('/api/auth/register').send({ ...credentials, password: 'short' })

		expect(invalid.status).toBe(400)
		expect(prisma.user.create).not.toHaveBeenCalled()

		vi.mocked(prisma.user.create).mockRejectedValueOnce({ code: 'P2002' })

		const duplicate = await register()

		expect(duplicate.status).toBe(409)
		expect(duplicate.headers['set-cookie']).toBeUndefined()
	})

	test.each([
		undefined,
		'session=bad',
		`session=${'a'.repeat(64)}`,
		`session=${'a'.repeat(64)}; session=${'b'.repeat(64)}`,
	])('rejects missing, malformed, unknown or ambiguous session cookies: %s', async (cookie) => {
		const req = request.get('/api/auth/me')
		if (cookie) {
			req.set('Cookie', cookie)
		}

		expect((await req).status).toBe(401)
	})

	test('rejects expired sessions and removes them', async () => {
		const response = await register()
		const tokenHash = hashSessionToken(getCookie(response).split('=')[1])

		vi.mocked(prisma.session.findUnique).mockResolvedValue({
			tokenHash,
			userId: publicUser.id,
			user: publicUser,
			expiresAt: new Date(0),
		} as never)

		const me = await request.get('/api/auth/me').set('Cookie', getCookie(response))

		expect(me.status).toBe(401)
		expect(prisma.session.deleteMany).toHaveBeenLastCalledWith({ where: { tokenHash } })
		expect(me.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')
	})

	test('logout revokes the cookie session without a token in the request body', async () => {
		const response = await register()
		const cookie = getCookie(response)
		const logout = await request.post('/api/auth/logout').set('Cookie', cookie)

		expect(logout.status).toBe(200)
		expect(prisma.session.deleteMany).toHaveBeenLastCalledWith({
			where: { tokenHash: hashSessionToken(cookie.split('=')[1]) },
		})

		expect(logout.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')

		vi.mocked(prisma.session.findUnique).mockResolvedValue(null)

		expect((await request.get('/api/auth/me').set('Cookie', cookie)).status).toBe(401)
		expect((await request.post('/api/auth/logout')).status).toBe(200)
	})

	test('logout-all uses the authenticated user id and revokes all their sessions', async () => {
		const response = await register()
		const logout = await request
			.post('/api/auth/logout-all')
			.set('Cookie', getCookie(response))
			.send({ userId: 'someone-else' })

		expect(logout.status).toBe(200)
		expect(prisma.session.deleteMany).toHaveBeenLastCalledWith({ where: { userId: publicUser.id } })
		expect((await request.post('/api/auth/logout-all')).status).toBe(401)
	})

	test('protects orders and rejects untrusted browser origins', async () => {
		expect((await request.get('/api/order')).status).toBe(401)

		const response = await request
			.post('/api/auth/register')
			.set('Origin', 'https://evil.example')
			.send(credentials)

		expect(response.status).toBe(403)
		expect(prisma.user.create).not.toHaveBeenCalled()

		const crossSite = await request.post('/api/auth/login').set('Sec-Fetch-Site', 'cross-site').send(credentials)

		expect(crossSite.status).toBe(403)
	})

	test('allows credentialed CORS only for configured origins', async () => {
		const allowed = await request.get('/').set('Origin', 'http://localhost:3000')

		expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000')
		expect(allowed.headers['access-control-allow-credentials']).toBe('true')

		const rejected = await request.get('/').set('Origin', 'https://evil.example')

		expect(rejected.headers['access-control-allow-origin']).toBeUndefined()
	})

	test('sets Secure cookies when configured for HTTPS', async () => {
		vi.stubEnv('COOKIE_SECURE', 'true')
		try {
			const response = await register()

			expect(response.headers['set-cookie'][0]).toContain('; Secure')
		} finally {
			vi.unstubAllEnvs()
		}
	})
})
