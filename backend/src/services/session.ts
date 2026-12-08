import { createHash, randomBytes } from 'node:crypto'
import { CookieOptions, Request, Response } from 'express'
import { prisma } from './db'

const cookieName = 'session'
const sessionLifetime = 7 * 24 * 60 * 60 * 1000

const cookieOptions = (): CookieOptions => {
	let secure = process.env.NODE_ENV === 'production'

	if (process.env.COOKIE_SECURE) {
		secure = process.env.COOKIE_SECURE === 'true'
	}

	return {
		httpOnly: true,
		sameSite: 'lax',
		secure,
		path: '/',
	}
}

export const hashSessionToken = (token: string) => {
	return createHash('sha256').update(token).digest('hex')
}

export const readSessionToken = (req: Request): string | undefined => {
	const cookieHeader = req.headers.cookie ?? ''
	const cookies = cookieHeader.split(';').map((cookie) => cookie.trim())

	const sessionCookies = cookies.filter((cookie) => cookie.startsWith(`${cookieName}=`))

	if (sessionCookies.length !== 1) {
		return undefined
	}

	const token = sessionCookies[0].slice(cookieName.length + 1)
	const validToken = /^[a-f0-9]{64}$/.test(token)

	if (!validToken) {
		return undefined
	}

	return token
}

export const clearSessionCookie = (res: Response) => {
	return res.clearCookie(cookieName, cookieOptions())
}

export const createSession = async (req: Request, res: Response, userId: string) => {
	const token = randomBytes(32).toString('hex')
	const tokenHash = hashSessionToken(token)

	const previousToken = readSessionToken(req)
	const now = new Date()
	const expiresAt = new Date(now.getTime() + sessionLifetime)

	await prisma.$transaction(async (transaction) => {
		// Revoke the previous browser session before issuing a replacement.
		if (previousToken) {
			const previousTokenHash = hashSessionToken(previousToken)

			await transaction.session.deleteMany({
				where: {
					tokenHash: previousTokenHash,
				},
			})
		}

		// Remove this user's expired sessions.
		await transaction.session.deleteMany({
			where: {
				userId,
				expiresAt: { lte: now },
			},
		})

		await transaction.session.create({
			data: {
				tokenHash,
				userId,
				expiresAt,
			},
		})
	})

	// No Max-Age: this is a browser-session cookie with a seven-day server limit.
	res.cookie(cookieName, token, cookieOptions())
}
