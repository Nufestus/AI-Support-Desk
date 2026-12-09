import AppError from '../../common/appError'
import { chatRepository } from './repository'

export const chatService = {
	async checkUserAccessToConversation(conversationId: string, userId: string) {
		const conversation = await chatRepository.findConversationForUser(conversationId, userId)

		if (!conversation) {
			throw new AppError(403, 'User does not have access to this conversation')
		}
	},
}
