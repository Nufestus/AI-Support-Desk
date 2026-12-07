import { prisma } from '../../services/db'

export const orderRepository = {
    async getByNumber(orderNumber: string) {
        return await prisma.order.findUnique({
            where: { orderNumber: Number(orderNumber) },
        })
    },
    async createOrder(orderData: any) {
        return await prisma.order.create({
            data: {
                contents: orderData.contents,
                ownerId: orderData.ownerId,
            },
        })
    },
    async updateOrder(orderData: any) {
        return await prisma.order.update({
            where: { id: orderData.params.orderId },
            data: { contents: orderData.body.contents },
        })
    },
    async deleteOrder(orderId: string) {
        return await prisma.order.delete({
            where: { id: orderId },
        })
    }
}
