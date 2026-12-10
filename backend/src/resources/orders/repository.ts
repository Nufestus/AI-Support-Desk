import { prisma } from '../../services/db'
import { z } from 'zod'
import { updateOrderSchema } from './schema'

export const orderRepository = {
	async getByNumber(orderNumber: string, ownerId: string) {
		return await prisma.order.findUnique({
			where: { orderNumber: Number(orderNumber), ownerId },
		})
	},

	async getById(orderId: string, ownerId: string) {
		return await prisma.order.findUnique({
			where: { id: orderId, ownerId },
		})
	},

	async getAllOrders(ownerId: string) {
		return await prisma.order.findMany({
			where: { ownerId },
		})
	},

	async createOrder(data: { price: number; ownerId: string }) {
		return await prisma.order.create({ data })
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
		const result = await prisma.order.updateMany({
			where: { orderNumber: Number(data.params.orderNumber), ownerId },
			data: { contents: data.body.contents },
		})

		if (!result.count) {
			return null
		}

		return this.getByNumber(data.params.orderNumber, ownerId)
	},

	async deleteOrder(orderNumber: string, ownerId: string) {
		const result = await prisma.order.deleteMany({
			where: { orderNumber: Number(orderNumber), ownerId },
		})

		return result.count > 0
	},
}
