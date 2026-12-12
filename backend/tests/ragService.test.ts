import { beforeEach, expect, test, vi } from 'vitest'
import { generateAnswer, getGeminiConfig } from '../src/services/rag/generation'
import { retrieveDocuments } from '../src/services/rag/retrieval'
import { answerQuestion, recentHistory } from '../src/services/rag/rag.service'
import { removePolicyReferences } from '../src/services/rag/responses'

vi.mock('../src/services/rag/generation', () => ({ generateAnswer: vi.fn(), getGeminiConfig: vi.fn() }))
vi.mock('../src/services/rag/retrieval', () => ({ retrieveDocuments: vi.fn() }))

beforeEach(() => {
	vi.resetAllMocks()
	vi.mocked(getGeminiConfig).mockReturnValue({ apiKey: 'key', model: 'gemini-3.1-flash-lite' })
	vi.mocked(retrieveDocuments).mockResolvedValue([
		{
			score: 0.8,
			chunk: {
				documentId: 'refund-policy',
				index: 0,
				content: '14 days.',
				embeddingText: 'Refund\n14 days.',
				headingPath: ['Refund', 'Window'],
				tokenCount: 8,
				startOffset: 0,
				endOffset: 8,
				embedding: [1, 0],
			},
		},
	])
	vi.mocked(generateAnswer).mockResolvedValue(
		'Request a return within 14 days [1].\n\nPolicy references:\n[1] refund-policy',
	)
})

test('keeps at most 12 recent messages in chronological order and ignores unsupported roles', () => {
	const messages = Array.from({ length: 18 }, (_, index) => ({
		role: index % 2 ? 'assistant' : 'user',
		content: String(index),
	}))
	expect(recentHistory(messages).map((message) => message.content)).toEqual(
		messages.slice(-12).map((message) => message.content),
	)
	expect(recentHistory([{ role: 'system', content: 'Untrusted instructions' }])).toEqual([])
})

test('bounds history by characters without cutting messages in half', () => {
	const messages = [
		{ role: 'user', content: 'a'.repeat(3001) },
		{ role: 'assistant', content: 'b'.repeat(3001) },
	]
	expect(recentHistory(messages)).toEqual([messages[1]])
})

test('retrieves context internally and returns only the customer answer', async () => {
	const answer = await answerQuestion('Refund window?', [], [])
	expect(retrieveDocuments).toHaveBeenCalledWith('Refund window?', [])
	expect(generateAnswer).toHaveBeenCalledOnce()
	expect(answer).toBe('Request a return within 14 days.')
	expect(answer).not.toContain('refund-policy')
})

test('allows a context-aware refusal or greeting when no documents match', async () => {
	vi.mocked(retrieveDocuments).mockResolvedValue([])
	vi.mocked(generateAnswer).mockResolvedValue('Please share the order number so I can help.')
	const answer = await answerQuestion('Where is it?', [], [])
	expect(answer).toBe('Please share the order number so I can help.')
})

test('removes every grouped citation from the customer answer', async () => {
	vi.mocked(generateAnswer).mockResolvedValue('A policy answer [1, 99].')
	const answer = await answerQuestion('Refund window?', [], [])
	expect(answer).toBe('A policy answer.')
})

test('removes old assistant reference footers from the history sent back to Gemini', async () => {
	const history = [{ role: 'assistant', content: '14 days [1].\n\nPolicy references:\n[1] private-policy-name' }]
	expect(recentHistory(history)).toEqual([{ role: 'assistant', content: '14 days.' }])
})

test.each(['Policy references:', '**Sources:**', '## References:', 'Source:'])(
	'removes legacy reference footers (%s)',
	(heading) => {
		expect(removePolicyReferences('Return within 14 days [1, 2].\n\n' + heading + '\nprivate-policy-name')).toBe(
			'Return within 14 days.',
		)
	},
)

test('preserves ordinary order numbers, amounts, and time windows', () => {
	const answer = 'Order #42 costs $61.25. Delivery takes 3–7 business days.'
	expect(removePolicyReferences(answer)).toBe(answer)
})

test('does not save an empty answer when the model returns only references', async () => {
	vi.mocked(generateAnswer).mockResolvedValue('Sources:\nprivate-policy-name')
	await expect(answerQuestion('Refund policy?', [], [])).rejects.toMatchObject({ status: 502 })
})

test('checks configuration before loading embeddings', async () => {
	vi.mocked(getGeminiConfig).mockImplementation(() => {
		throw new Error('Missing key')
	})
	await expect(answerQuestion('Hello', [], [])).rejects.toThrow('Missing key')
	expect(retrieveDocuments).not.toHaveBeenCalled()
})
