import { z } from 'zod'

export const getByNumberSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})

export const getByIdSchema = z.object({
	orderId: z.string().uuid(),
})

const orderItemSchema = z.object({
	name: z.string().trim().min(1).max(100),
	quantity: z.number().int().positive().max(2147483647),
})

const orderFieldsSchema = z.object({
	price: z.number().positive(),
	contents: z.array(orderItemSchema).min(1).max(100),
})

export const createOrderSchema = orderFieldsSchema

export const addContentToOrderSchema = z.object({
	params: z.object({
		orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
	}),
	body: orderItemSchema,
})

export const updateOrderSchema = z.object({
	params: z.object({
		orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
	}),
	body: orderFieldsSchema
		.partial()
		.extend({
			status: z.enum(['PENDING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).optional(),
			trackingNumber: z.string().trim().min(1).max(200).optional(),
		})
		.refine((body) => Object.values(body).some((value) => value !== undefined), {
			message: 'Provide at least one order field to update',
		}),
})

export const deleteOrderSchema = z.object({
	orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})
