import { Request, Response } from 'express'
import { prisma } from '../../services/db'
import AppError from '../../common/appError'
import { userRepository } from './repository'
import * as zd from './schema'
import { clearSessionCookie, createSession, hashSessionToken, readSessionToken } from '../../services/session'

export const userController = {
	async registerUser(req: Request, res: Response) {
		const result = zd.registerUserSchema.safeParse(req.body)

		if (!result.success) {
			throw new AppError(400, 'Invalid request body')
		}

		const user = await userRepository.registerUser(result.data)

		await createSession(req, res, user.id)

		res.status(201).json(user)
	},

	async loginUser(req: Request, res: Response) {
		const result = zd.loginUserSchema.safeParse(req.body)

		if (!result.success) {
			throw new AppError(400, 'Invalid request body')
		}

		const user = await userRepository.loginUser(result.data)

		await createSession(req, res, user.id)

		res.json(user)
	},

	async logoutUser(req: Request, res: Response) {
		const token = readSessionToken(req)

		if (token) {
			const tokenHash = hashSessionToken(token)

			await prisma.session.deleteMany({
				where: { tokenHash },
			})
		}

		clearSessionCookie(res)

		res.json({ message: 'User logged out successfully' })
	},

	getCurrentUser(req: Request, res: Response) {
		res.json(req.user)
	},

	async logoutAllSessions(req: Request, res: Response) {
		if (!req.user) {
			throw new AppError(401, 'Unauthorized')
		}

		await prisma.session.deleteMany({
			where: { userId: req.user.id },
		})

		clearSessionCookie(res)

		res.json({ message: 'All sessions logged out successfully' })
	},
}
