import { Router } from 'express'
import { orderController } from './controller'

const router = Router()

router.get('/:orderNumber', orderController.getByNumber)
router.get('/id/:orderId', orderController.getById)
router.post('/createOrder', orderController.createOrder)
router.patch('/:orderNumber', orderController.updateOrder)
router.delete('/:orderNumber', orderController.deleteOrder)
router.get('/', orderController.getAllOrders)

export default router
