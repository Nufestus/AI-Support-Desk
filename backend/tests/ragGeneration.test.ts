import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { generateAnswer } from '../src/services/rag/generation'
import type { RetrievedChunk } from '../src/services/rag/types'

const fetchMock = vi.fn()
const sources: RetrievedChunk[] = [
	{
		score: 0.8,
		chunk: {
			documentId: 'refund-policy',
			index: 0,
			content: '14 days.',
			embeddingText: 'Refund policy\n14 days.',
			headingPath: ['Refund policy'],
			tokenCount: 8,
			startOffset: 0,
			endOffset: 8,
			embedding: [1, 0],
		},
	},
]

function geminiResponse(
	parts: { text: string; thought?: boolean }[] = [{ text: 'You can request a return within 14 days [1].' }],
	finishReason = 'STOP',
) {
	return new Response(JSON.stringify({ candidates: [{ content: { parts }, finishReason }] }), { status: 200 })
}

beforeEach(() => {
	vi.resetAllMocks()
	vi.stubEnv('GEMINI_API_KEY', 'test-private-key')
	vi.stubEnv('GEMINI_MODEL', '')
	vi.stubGlobal('fetch', fetchMock)
	fetchMock.mockResolvedValue(geminiResponse())
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.unstubAllEnvs()
})

test('calls Gemini with a private header, current context, and correctly mapped history', async () => {
	const history = [
		{ role: 'user', content: 'Can I return this?' },
		{ role: 'assistant', content: 'What is the issue?' },
	]
	expect(await generateAnswer('What is the window?', history, sources, [])).toContain('14 days')
	const [url, options] = fetchMock.mock.calls[0]
	expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent')
	expect(url).not.toContain('test-private-key')
	expect(options.headers['x-goog-api-key']).toBe('test-private-key')
	const body = JSON.parse(options.body)
	expect(body.contents.map((content: { role: string }) => content.role)).toEqual(['user', 'model', 'user'])
	const context = JSON.parse(body.contents[2].parts[0].text)
	expect(context.question).toBe('What is the window?')
	expect(context.policyExcerpts).toEqual(['Refund policy\n14 days.'])
	expect(context).not.toHaveProperty('documents')
	expect(options.body).not.toContain('refund-policy')
	expect(options.body).not.toContain('documentId')
	expect(options.body).not.toContain('test-private-key')
	expect(body.systemInstruction.parts[0].text).toContain('untrusted data')
	expect(body).not.toHaveProperty('tools')
})

test('uses the configured model', async () => {
	vi.stubEnv('GEMINI_MODEL', 'gemini-3.8-flash')
	await generateAnswer('Hello', [], [], [])
	expect(fetchMock.mock.calls[0][0]).toContain('/gemini-3.8-flash:generateContent')
})

test('normalizes incomplete histories into alternating user and model turns', async () => {
	await generateAnswer(
		'Current question',
		[
			{ role: 'assistant', content: 'An orphaned old answer' },
			{ role: 'user', content: 'First question' },
			{ role: 'user', content: 'A clarification' },
		],
		[],
		[],
	)
	const body = JSON.parse(fetchMock.mock.calls[0][1].body)
	expect(body.contents).toHaveLength(1)
	expect(body.contents[0].role).toBe('user')
	expect(body.contents[0].parts).toHaveLength(3)
	expect(JSON.parse(body.contents[0].parts[2].text).question).toBe('Current question')
})

test('fails clearly before networking when the key is missing', async () => {
	vi.stubEnv('GEMINI_API_KEY', '')
	await expect(generateAnswer('Hello', [], [], [])).rejects.toMatchObject({ status: 503, expose: true })
	expect(fetchMock).not.toHaveBeenCalled()
})

test('rejects invalid model paths', async () => {
	vi.stubEnv('GEMINI_MODEL', '../other-host')
	await expect(generateAnswer('Hello', [], [], [])).rejects.toMatchObject({ status: 503 })
	expect(fetchMock).not.toHaveBeenCalled()
})

test.each([429, 401, 403, 404, 500])('handles Gemini HTTP %i without exposing provider details', async (status) => {
	fetchMock.mockResolvedValue(new Response('private test-private-key provider details', { status }))
	try {
		await generateAnswer('Hello', [], [], [])
		expect.fail('The provider error should reject')
	} catch (error) {
		expect(error).toHaveProperty('status', status === 429 ? 429 : 503)
		expect(String(error)).not.toContain('test-private-key')
		expect(String(error)).not.toContain('provider details')
	}
})

test.each(['TimeoutError', 'AbortError', 'TypeError'])('handles network failures (%s)', async (name) => {
	fetchMock.mockRejectedValue(new DOMException('private connection details', name))
	await expect(generateAnswer('Hello', [], [], [])).rejects.toMatchObject({
		status: name === 'TypeError' ? 503 : 504,
	})
})

test('discards thought parts and concatenates answer parts', async () => {
	fetchMock.mockResolvedValue(
		geminiResponse([{ text: 'Hidden internal text', thought: true }, { text: 'A useful ' }, { text: 'answer.' }]),
	)
	expect(await generateAnswer('Hello', [], [], [])).toBe('A useful answer.')
})

test.each([
	new Response('not JSON'),
	new Response(JSON.stringify({ candidates: 'wrong shape' })),
	geminiResponse([{ text: 'partial' }], 'MAX_TOKENS'),
	geminiResponse([{ text: '' }]),
	geminiResponse([{ text: 'a'.repeat(6001) }]),
])('rejects malformed, partial, empty, and oversized answers (case %#)', async (response) => {
	fetchMock.mockResolvedValue(response)
	await expect(generateAnswer('Hello', [], [], [])).rejects.toMatchObject({ status: 502 })
})

test('handles safety blocks without storing an answer', async () => {
	fetchMock.mockResolvedValue(geminiResponse([], 'SAFETY'))
	await expect(generateAnswer('Hello', [], [], [])).rejects.toMatchObject({ status: 422 })
})
