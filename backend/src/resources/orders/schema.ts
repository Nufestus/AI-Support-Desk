import { z } from 'zod'

export const getByNumberSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})

export const getByIdSchema = z.object({
	orderId: z.string().uuid(),
})

export const createOrderSchema = z.object({
	contents: z.string().max(1000),
})

export const updateOrderSchema = z.object({
	params: z.object({
		orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
	}),
	body: z.object({
		contents: z.string().max(1000),
	}),
})

export const deleteOrderSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})
