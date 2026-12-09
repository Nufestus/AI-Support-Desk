import { Router } from 'express'

const router: Router = Router()

// import routes
import userRouter from '../resources/users/routes'
import orderRouter from '../resources/orders/routes'
import aiChatRouter from '../resources/aiChat/routes'
import authenticate from '../middlewares/authentication'

// Higher level routes definition
router.use('/auth', userRouter)

router.use(authenticate) // Apply authentication middleware to all routes below
router.use('/order', orderRouter)
router.use('/ai-chat', aiChatRouter)

export default router
