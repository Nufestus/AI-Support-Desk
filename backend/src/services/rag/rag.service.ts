import { generateAnswer, getGeminiConfig } from './generation'
import { retrieveDocuments } from './retrieval'
import { removePolicyReferences } from './responses'
import AppError from '../../common/appError'
import type { ChatHistoryMessage, SupportOrder } from './types'

export function recentHistory(messages: ChatHistoryMessage[]): ChatHistoryMessage[] {
	const history: ChatHistoryMessage[] = []
	let characters = 0
	for (let index = messages.length - 1; index >= 0 && history.length < 12; index--) {
		const message = messages[index]
		if (message.role !== 'user' && message.role !== 'assistant') continue
		const content = message.role === 'assistant' ? removePolicyReferences(message.content) : message.content
		if (!content) continue
		if (characters + content.length > 6000) break
		history.unshift({ role: message.role, content })
		characters += content.length
	}
	return history
}

export async function answerQuestion(
	question: string,
	messages: ChatHistoryMessage[],
	orders: SupportOrder[],
): Promise<string> {
	const config = getGeminiConfig()
	const history = recentHistory(messages)
	const matches = await retrieveDocuments(question, history)
	const content = removePolicyReferences(await generateAnswer(question, history, matches, orders, config))
	if (!content) throw new AppError(502, 'Gemini did not provide an answer. Please rephrase your question.', true)
	return content
}
