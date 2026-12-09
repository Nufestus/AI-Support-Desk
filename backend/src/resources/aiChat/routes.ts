import { Router } from 'express'
import { aiChatController } from './controller'

const router = Router()

router.post('/new-conversation', aiChatController.newConversation)
router.get('/get-conversations', aiChatController.getConversations)
router.get('/get-conversation/:conversationId', aiChatController.getConversationById)

router.post('/conversation/:conversationId/messages', aiChatController.addMessage)
router.delete('/conversation/:conversationId/messages/:messageId', aiChatController.deleteMessage)

export default router
