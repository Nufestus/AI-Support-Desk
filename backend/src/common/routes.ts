import { Router } from 'express'

const router: Router = Router()

// import routes
import userRouter from '../resources/users/routes'
import orderRouter from '../resources/orders/routes'

// Higher level routes definition
router.use('/user', userRouter)
router.use('/order', orderRouter)

export default router
