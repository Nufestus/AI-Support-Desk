import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'

vi.mock('../src/services/db', () => ({
	prisma: {
		order: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
		session: { findUnique: vi.fn() },
	},
}))

const request = supertest(app)
const findUnique = vi.fn()

beforeEach(() => {
	vi.clearAllMocks()

	vi.mocked(prisma.session.findUnique).mockResolvedValue({
		tokenHash: 'hash',
		userId: 'user-id',
		expiresAt: new Date(Date.now() + 60000),
		user: { id: 'user-id', name: 'Alice', email: 'alice@example.com' },
	} as never)

	vi.mocked(prisma.order.findUnique).mockImplementation(findUnique)
})

describe('GET /api/order/:orderNumber', () => {
	test('looks up an order by its number', async () => {
		const order = { id: 'order-id', orderNumber: 42, ownerId: 'user-id', contents: 'Example' }
		findUnique.mockResolvedValue(order)

		const response = await request.get('/api/order/42').set('Cookie', `session=${'a'.repeat(64)}`)

		expect(response.status).toBe(200)
		expect(response.body).toEqual(order)
		expect(findUnique).toHaveBeenCalledWith({ where: { orderNumber: 42, ownerId: 'user-id' } })
	})

	test('rejects an invalid order number', async () => {
		const response = await request.get('/api/order/not-a-number').set('Cookie', `session=${'a'.repeat(64)}`)

		expect(response.status).toBe(400)
		expect(response.body).toEqual({ error: 'Invalid request parameters' })
		expect(findUnique).not.toHaveBeenCalled()
	})

	test('returns 404 when the order number does not exist', async () => {
		findUnique.mockResolvedValue(null)

		const response = await request.get('/api/order/42').set('Cookie', `session=${'a'.repeat(64)}`)

		expect(response.status).toBe(404)
		expect(response.body).toEqual({ error: 'Order not found' })
	})
})

describe('Order ownership', () => {
	const cookie = `session=${'a'.repeat(64)}`

	test('sets the owner from req.user.id, ignoring client-supplied owner ids', async () => {
		vi.mocked(prisma.order.create).mockResolvedValue({
			id: 'order-id',
			orderNumber: 1,
			ownerId: 'user-id',
			contents: 'Test',
		})

		const response = await request
			.post('/api/order/createOrder')
			.set('Cookie', cookie)
			.send({ contents: 'Test', ownerId: 'another-user' })

		expect(response.status).toBe(201)
		expect(prisma.order.create).toHaveBeenCalledWith({ data: { contents: 'Test', ownerId: 'user-id' } })
	})

	test('lists only the authenticated user orders', async () => {
		vi.mocked(prisma.order.findMany).mockResolvedValue([])

		expect((await request.get('/api/order').set('Cookie', cookie)).status).toBe(200)
		expect(prisma.order.findMany).toHaveBeenCalledWith({ where: { ownerId: 'user-id' } })
	})

	test('prevents modifying another user orders', async () => {
		vi.mocked(prisma.order.updateMany).mockResolvedValue({ count: 0 })

		const response = await request.patch('/api/order/42').set('Cookie', cookie).send({ contents: 'Changed' })

		expect(response.status).toBe(404)
		expect(prisma.order.updateMany).toHaveBeenCalledWith({
			where: { orderNumber: 42, ownerId: 'user-id' },
			data: { contents: 'Changed' },
		})
	})

	test('prevents deleting another user orders', async () => {
		vi.mocked(prisma.order.deleteMany).mockResolvedValue({ count: 0 })

		expect((await request.delete('/api/order/42').set('Cookie', cookie)).status).toBe(404)
		expect(prisma.order.deleteMany).toHaveBeenCalledWith({ where: { orderNumber: 42, ownerId: 'user-id' } })
	})
})
