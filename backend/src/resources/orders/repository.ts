import { prisma } from '../../services/db'
import { z } from 'zod'
import { createOrderSchema, updateOrderSchema } from './schema'
import AppError from '../../common/appError'

export const orderRepository = {
	async getForAssistant(ownerId: string, orderNumber?: number) {
		const orders = await prisma.order.findMany({
			where: { ownerId, ...(orderNumber === undefined ? {} : { orderNumber }) },
			orderBy: [{ dateCreated: { sort: 'desc', nulls: 'last' } }, { orderNumber: 'desc' }],
			take: orderNumber === undefined ? 3 : 1,
			select: {
				orderNumber: true,
				status: true,
				trackingNumber: true,
				price: true,
				dateCreated: true,
				dateUpdated: true,
				contents: { select: { name: true, quantity: true }, take: 20 },
				_count: { select: { contents: true } },
			},
		})
		return orders.map(({ _count, ...order }) => ({ ...order, itemCount: _count.contents }))
	},

	async getByNumber(orderNumber: string, ownerId: string) {
		return await prisma.order.findUnique({
			where: { orderNumber: Number(orderNumber), ownerId },
			include: { contents: true },
		})
	},

	async getById(orderId: string, ownerId: string) {
		return await prisma.order.findUnique({
			where: { id: orderId, ownerId },
			include: { contents: true },
		})
	},

	async getAllOrders(ownerId: string) {
		return await prisma.order.findMany({
			where: { ownerId },
			include: { contents: true },
			orderBy: [{ dateCreated: { sort: 'desc', nulls: 'last' } }, { orderNumber: 'desc' }],
		})
	},

	async createOrder({ contents, ...data }: z.infer<typeof createOrderSchema> & { ownerId: string }) {
		return await prisma.order.create({
			data: { ...data, contents: { create: contents } },
			include: { contents: true },
		})
	},

	async addContentToOrder(orderNumber: string, content: { name: string; quantity: number }) {
		const order = await prisma.order.findUnique({
			where: { orderNumber: Number(orderNumber) },
		})

		if (!order) {
			return null
		}

		return prisma.content.create({
			data: {
				orderId: order.id,
				name: content.name,
				quantity: content.quantity,
			},
		})
	},

	async updateOrder(data: z.infer<typeof updateOrderSchema>, ownerId: string) {
		const { contents, ...fields } = data.body
		try {
			// One nested write keeps item replacement and order changes atomic.
			return await prisma.order.update({
				where: { orderNumber: Number(data.params.orderNumber), ownerId },
				data: {
					...fields,
					...(contents === undefined ? {} : { contents: { deleteMany: {}, create: contents } }),
				},
				include: { contents: true },
			})
		} catch (error) {
			if (error && typeof error === 'object' && 'code' in error) {
				if (error.code === 'P2025') return null
				if (error.code === 'P2002') throw new AppError(409, 'This tracking number is already in use')
			}
			throw error
		}
	},

	async deleteOrder(orderNumber: string, ownerId: string) {
		const result = await prisma.order.deleteMany({
			where: { orderNumber: Number(orderNumber), ownerId },
		})

		return result.count > 0
	},
}
