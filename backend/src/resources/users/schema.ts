import { z } from 'zod'

const email = z.string().trim().toLowerCase().email().max(254)
const password = z.string().min(8).max(128)

export const registerUserSchema = z.object({
	username: z.string().trim().min(3).max(30),
	email,
	password,
})

export const loginUserSchema = z.object({
	email,
	password,
})
