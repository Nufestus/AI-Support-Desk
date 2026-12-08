import { prisma } from '../../services/db'
import { z } from 'zod'
import { updateOrderSchema } from './schema'

export const orderRepository = {
	async getByNumber(orderNumber: string, ownerId: string) {
		return prisma.order.findUnique({
			where: { orderNumber: Number(orderNumber), ownerId },
		})
	},

	async getById(orderId: string, ownerId: string) {
		return prisma.order.findUnique({
			where: { id: orderId, ownerId },
		})
	},

	async getAllOrders(ownerId: string) {
		return prisma.order.findMany({
			where: { ownerId },
		})
	},

	async createOrder(data: { contents: string; ownerId: string }) {
		return prisma.order.create({ data })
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
