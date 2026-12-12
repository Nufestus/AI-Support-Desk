import AppError from '../../common/appError'
import { embed } from './embedding'
import { getIndexedChunks } from './indexing'
import { getTokenizer } from './tokenizer'
import type { ChatHistoryMessage, RetrievedChunk } from './types'

export function cosineSimilarity(left: number[], right: number[]): number {
	if (!left.length || left.length !== right.length) throw new Error('Embedding dimensions do not match.')
	let dotProduct = 0
	let leftLength = 0
	let rightLength = 0
	for (let index = 0; index < left.length; index++) {
		if (!Number.isFinite(left[index]) || !Number.isFinite(right[index])) throw new Error('Invalid embedding value.')
		dotProduct += left[index] * right[index]
		leftLength += left[index] ** 2
		rightLength += right[index] ** 2
	}
	if (!leftLength || !rightLength) return 0
	return dotProduct / Math.sqrt(leftLength * rightLength)
}

export async function retrieveDocuments(question: string, history: ChatHistoryMessage[]): Promise<RetrievedChunk[]> {
	const tokenizer = await getTokenizer()
	if (tokenizer.countTokens(question) > tokenizer.inputLimit) {
		throw new AppError(400, 'Please shorten your question so it fits the embedding model input limit.')
	}

	let query = question
	if (/\b(it|that|those|them|they|this)\b|^(and|what about|how about)\b/i.test(question)) {
		for (let index = history.length - 1; index >= 0; index--) {
			if (history[index].role !== 'user') continue
			const followUp = history[index].content + '\nFollow-up: ' + question
			if (tokenizer.countTokens(followUp) <= tokenizer.inputLimit) query = followUp
			break
		}
	}

	const chunks = await getIndexedChunks()
	if (!chunks.length) return []
	const questionEmbedding = await embed(query)
	const matches: RetrievedChunk[] = []
	for (const chunk of chunks) {
		const score = cosineSimilarity(questionEmbedding, chunk.embedding)
		if (score >= 0.25) matches.push({ chunk, score })
	}
	matches.sort((left, right) => right.score - left.score)
	return matches.slice(0, 4)
}
