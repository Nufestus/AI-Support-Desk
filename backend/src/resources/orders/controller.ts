import { NextFunction, Request, Response } from 'express'
import { prisma } from '../../services/db'
import AppError from '../../common/appError'
import { orderRepository } from './repository'
import * as zd from './schema'

export const orderController = {

  	async getByNumber(req: Request, res: Response) {
		const Data = zd.getByNumberSchema.safeParse(req.params)
		if (!Data.success) {
			throw new AppError(400, 'Invalid request parameters');
		}

		const orderNumber = Data.data.orderNumber;

		const order = await orderRepository.getByNumber(orderNumber);
		if (!order) {
			throw new AppError(404, 'Order not found');
		}

		res.status(200).json(order);
  	},

	async createOrder(req: Request, res: Response) {
		const Data = zd.createOrderSchema.safeParse(req.body)
		if (!Data.success) {
			throw new AppError(400, 'Invalid request body');
		}

		const newOrder = await orderRepository.createOrder(Data.data);
		if (!newOrder) {
			throw new AppError(500, 'Failed to create order');
		}

		res.status(201).json(newOrder);
	},

	async updateOrder(req: Request, res: Response) {
		const Data = zd.updateOrderSchema.safeParse(req)
		if (!Data.success) {
			throw new AppError(400, 'Invalid request body');
		}

		const updatedOrder = await orderRepository.updateOrder(Data.data);
		if (!updatedOrder) {
			throw new AppError(404, 'Order not found');
		}

		res.status(200).json(updatedOrder);
	},
	
	async deleteOrder(req: Request, res: Response) {
		const Data = zd.deleteOrderSchema.safeParse(req.params)
		if (!Data.success) {
			throw new AppError(400, 'Invalid request parameters');
		}

		const deletedOrder = await orderRepository.deleteOrder(Data.data.orderId);
		if (!deletedOrder) {
			throw new AppError(404, 'Order not found');
		}

		res.status(200).json({ message: 'Order deleted successfully' });
	},

	async getAllOrders(req: Request, res: Response) {
		const orders = await prisma.order.findMany();
		res.status(200).json(orders);
	}
}
