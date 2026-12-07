import { z } from 'zod';
import { Request } from 'express'

export const getByNumberSchema = z.object({
    orderNumber: z.string().regex(/^\d+$/, 'Order number must be a numeric string'),
})

export const createOrderSchema = z.object({
    ownerId: z.string().uuid(),
    contents: z.string().max(1000),
})

export const updateOrderSchema = z.object({
    params: z.object({
        orderId: z.string().uuid(),
    }),
    body: z.object({
        contents: z.string().max(1000),
    }),
})

export const deleteOrderSchema = z.object({
    orderId: z.string().uuid(),
})