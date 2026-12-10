import { z } from 'zod'

export const getByNumberSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})

export const getByIdSchema = z.object({
	orderId: z.string().uuid(),
})

export const createOrderSchema = z.object({
	price: z.number().positive(),
	contents: z.array(
		z.object({
			name: z.string().max(100),
			quantity: z.number().positive(),
		}),
	),
})

export const addContentToOrderSchema = z.object({
	params: z.object({
		orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
	}),
	body: z.object({
		name: z.string().max(100),
		quantity: z.number().positive(),
	}),
})

export const updateOrderSchema = z.object({
	params: z.object({
		orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
	}),
	body: z.object({
		contents: z.array(
			z.object({
				name: z.string().max(100),
				quantity: z.number().positive(),
			}),
		),
	}),
})

export const deleteOrderSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})
