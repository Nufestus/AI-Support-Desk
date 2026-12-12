import AppError from '../../common/appError'
import { chatRepository } from './repository'
import { orderRepository } from '../orders/repository'
import { answerQuestion } from '../../services/rag/rag.service'
import logger from '../../common/logger'
import type { ChatHistoryMessage } from '../../services/rag/types'

const activeReplies = new Set<string>()
const FALLBACK_REPLY = "I'm having trouble responding right now. Please try again in a moment."

function orderNumberFrom(text: string): number | undefined {
	const match = text.match(/(?:\border(?:\s+(?:number|no\.?))?\s*#?\s*|#)(\d+)\b/i)
	if (!match) return undefined
	const number = Number(match[1])
	if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647)
		throw new AppError(400, 'Invalid order number')
	return number
}

async function ordersForQuestion(userId: string, question: string, history: ChatHistoryMessage[]) {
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
	if (orderNumber !== undefined || personalOrderQuestion) return orderRepository.getForAssistant(userId, orderNumber)
	return []
}

export const chatService = {
	async sendMessage(conversationId: string, userId: string, question: string) {
		await chatService.checkUserAccessToConversation(conversationId, userId)
		if (activeReplies.has(userId)) throw new AppError(409, 'A reply is already being generated. Please wait.')
		activeReplies.add(userId)
		try {
			const userMessage = await chatRepository.saveMessage(conversationId, userId, 'user', question)
			let answer = FALLBACK_REPLY
			try {
				const history = await chatRepository.getRecentMessages(conversationId, userId, userMessage.id)
				const orders = await ordersForQuestion(userId, question, history)
				answer = await answerQuestion(question, history, orders)
			} catch (error) {
				logger.warn({ err: error, conversationId }, 'Could not generate a support reply; using fallback')
			}
			const timestamp = new Date(Math.max(Date.now(), userMessage.timestamp.getTime() + 1))
			const assistantMessage = await chatRepository.saveMessage(
				conversationId,
				userId,
				'assistant',
				answer,
				timestamp,
			)
			return { messages: [userMessage, assistantMessage] }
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
