import { Router } from 'express'
import { userController } from './controller'
import authenticate from '../../middlewares/authentication'

const router = Router()

router.use((req, res, next) => {
	res.set('Cache-Control', 'no-store')

	next()
})

router.post('/register', userController.registerUser)
router.post('/login', userController.loginUser)
router.post('/logout', userController.logoutUser)
router.get('/me', authenticate, userController.getCurrentUser)
router.post('/logout-all', authenticate, userController.logoutAllSessions)

export default router
