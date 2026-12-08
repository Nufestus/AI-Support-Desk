import { NextFunction, Request, Response } from 'express'
import AppError from '../common/appError'
import { prisma } from '../services/db'
import { clearSessionCookie, hashSessionToken, readSessionToken } from '../services/session'

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
	const token = readSessionToken(req)

	if (!token) {
		throw new AppError(401, 'Unauthorized')
	}

	const tokenHash = hashSessionToken(token)

	const session = await prisma.session.findUnique({
		where: { tokenHash },
		include: {
			user: {
				select: {
					id: true,
					name: true,
					email: true,
				},
			},
		},
	})

	if (!session || session.expiresAt <= new Date()) {
		if (session) {
			await prisma.session.deleteMany({
				where: { tokenHash },
			})
		}

		clearSessionCookie(res)

		throw new AppError(401, 'Unauthorized')
	}

	req.user = session.user

	next()
}

export default authenticate
