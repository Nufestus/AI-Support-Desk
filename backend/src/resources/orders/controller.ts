import { Request, Response } from 'express'
import AppError from '../../common/appError'
import { orderRepository } from './repository'
import * as zd from './schema'

export const orderController = {
	async getByNumber(req: Request, res: Response) {
		const result = zd.getByNumberSchema.safeParse(req.params)

		if (!result.success) {
			throw new AppError(400, 'Invalid request parameters')
		}

		const orderNumber = result.data.orderNumber

		const order = await orderRepository.getByNumber(orderNumber, req.user!.id)

		if (!order) {
			throw new AppError(404, 'Order not found')
		}

		res.status(200).json(order)
	},

	async getById(req: Request, res: Response) {
		const result = zd.getByIdSchema.safeParse(req.params)

		if (!result.success) {
			throw new AppError(400, 'Invalid request parameters')
		}

		const orderId = result.data.orderId

		const order = await orderRepository.getById(orderId, req.user!.id)

		if (!order) {
			throw new AppError(404, 'Order not found')
		}

		res.status(200).json(order)
	},

	async createOrder(req: Request, res: Response) {
		const result = zd.createOrderSchema.safeParse(req.body)

		if (!result.success) {
			throw new AppError(400, 'Invalid request body')
		}

		const newOrder = await orderRepository.createOrder({ ...result.data, ownerId: req.user!.id })

		if (!newOrder) {
			throw new AppError(500, 'Failed to create order')
		}

		res.status(201).json(newOrder)
	},

	async addContentToOrder(req: Request, res: Response) {
		const result = zd.addContentToOrderSchema.safeParse({ params: req.params, body: req.body })
		if (!result.success) {
			throw new AppError(400, 'Invalid request body or parameters')
		}

		const updatedOrder = await orderRepository.addContentToOrder(result.data.params.orderNumber, {
			name: result.data.body.name,
			quantity: result.data.body.quantity,
		})

		if (!updatedOrder) {
			throw new AppError(404, 'Order not found')
		}

		res.status(200).json(updatedOrder)
	},

	async updateOrder(req: Request, res: Response) {
		const result = zd.updateOrderSchema.safeParse({ params: req.params, body: req.body })

		if (!result.success) {
			throw new AppError(400, 'Invalid request body')
		}

		const updatedOrder = await orderRepository.updateOrder(result.data, req.user!.id)

		if (!updatedOrder) {
			throw new AppError(404, 'Order not found')
		}

		res.status(200).json(updatedOrder)
	},

	async deleteOrder(req: Request, res: Response) {
		const result = zd.deleteOrderSchema.safeParse(req.params)

		if (!result.success) {
			throw new AppError(400, 'Invalid request parameters')
		}

		const deletedOrder = await orderRepository.deleteOrder(result.data.orderNumber, req.user!.id)

		if (!deletedOrder) {
			throw new AppError(404, 'Order not found')
		}

		res.status(200).json({ message: 'Order deleted successfully' })
	},

	async getAllOrders(req: Request, res: Response) {
		const orders = await orderRepository.getAllOrders(req.user!.id)

		if (!orders) {
			throw new AppError(404, 'No orders found')
		}

		res.status(200).json(orders)
	},
}
