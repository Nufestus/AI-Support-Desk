import { Router } from 'express'
import { orderController } from './controller'

const router = Router()

router.post('/createOrder', orderController.createOrder);
router.get('/:orderNumber', orderController.getByNumber);
router.patch('/:orderId', orderController.updateOrder);
router.delete('/:orderId', orderController.deleteOrder);
router.get('/', orderController.getAllOrders);

export default router
