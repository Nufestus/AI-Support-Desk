import { prisma } from '../../services/db'
import { hashPassword, verifyPassword } from '../../services/password'
import AppError from '../../common/appError'
import { z } from 'zod'
import { registerUserSchema, loginUserSchema } from './schema'

const publicUserFields = {
	id: true,
	name: true,
	email: true,
} as const

export const userRepository = {
	async registerUser(data: z.infer<typeof registerUserSchema>) {
		const passwordHash = await hashPassword(data.password)

		try {
			return await prisma.user.create({
				data: {
					name: data.username,
					email: data.email,
					passwordHash,
				},
				select: publicUserFields,
			})
		} catch (error) {
			const duplicateUser = error && typeof error === 'object' && 'code' in error && error.code === 'P2002'

			if (duplicateUser) {
				throw new AppError(409, 'Username or email already registered')
			}

			throw error
		}
	},

	async loginUser(data: z.infer<typeof loginUserSchema>) {
		const user = await prisma.user.findUnique({
			where: { email: data.email },
		})

		const validPassword = await verifyPassword(data.password, user?.passwordHash)

		if (!user || !validPassword) {
			throw new AppError(401, 'Invalid email or password')
		}

		return {
			id: user.id,
			name: user.name,
			email: user.email,
		}
	},
}
