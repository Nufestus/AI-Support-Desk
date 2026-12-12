import AppError from '../../common/appError'
import { chatRepository } from './repository'
import { orderRepository } from '../orders/repository'
import { answerQuestion } from '../../services/rag/rag.service'

const activeReplies = new Set<string>()

function orderNumberFrom(text: string): number | undefined {
	const match = text.match(/(?:\border(?:\s+(?:number|no\.?))?\s*#?\s*|#)(\d+)\b/i)
	if (!match) return undefined
	const number = Number(match[1])
	if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647)
		throw new AppError(400, 'Invalid order number')
	return number
}

export const chatService = {
	async sendMessage(conversationId: string, userId: string, question: string) {
		await chatService.checkUserAccessToConversation(conversationId, userId)
		if (activeReplies.has(userId)) throw new AppError(409, 'A reply is already being generated. Please wait.')
		activeReplies.add(userId)
		try {
			const history = await chatRepository.getRecentMessages(conversationId, userId)
			let orderNumber = orderNumberFrom(question)
			let orderQuestion = question
			if (orderNumber === undefined && /\b(it|that|this|they|them|those)\b/i.test(question)) {
				for (let index = history.length - 1; index >= 0; index--) {
					if (history[index].role !== 'user') continue
					orderNumber = orderNumberFrom(history[index].content)
					orderQuestion += ' ' + history[index].content
					break
				}
			}
			const personalOrderQuestion =
				/\b(my|mine|latest|recent)\b/i.test(orderQuestion) &&
				/\b(orders?|parcels?|packages?|deliver(?:y|ies)|tracking|purchases?)\b/i.test(orderQuestion)
			const orders =
				orderNumber !== undefined || personalOrderQuestion
					? await orderRepository.getForAssistant(userId, orderNumber)
					: []
			const answer = await answerQuestion(question, history, orders)
			const messages = await chatRepository.saveTurn(conversationId, userId, question, answer)
			return { messages }
		} finally {
			activeReplies.delete(userId)
		}
	},

	async checkUserAccessToConversation(conversationId: string, userId: string) {
		const conversation = await chatRepository.findConversationForUser(conversationId, userId)

		if (!conversation) {
			throw new AppError(403, 'User does not have access to this conversation')
		}
	},
}
