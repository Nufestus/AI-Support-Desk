import { beforeEach, describe, expect, test, vi } from 'vitest'
import { embed } from '../src/services/rag/embedding'
import { getIndexedChunks } from '../src/services/rag/indexing'
import { cosineSimilarity, retrieveDocuments } from '../src/services/rag/retrieval'
import { getTokenizer } from '../src/services/rag/tokenizer'
import type { IndexedChunk } from '../src/services/rag/types'

vi.mock('../src/services/rag/embedding', () => ({ embed: vi.fn() }))
vi.mock('../src/services/rag/indexing', () => ({ getIndexedChunks: vi.fn() }))
vi.mock('../src/services/rag/tokenizer', () => ({ getTokenizer: vi.fn() }))

function chunk(index: number, embedding: number[]): IndexedChunk {
	return {
		documentId: 'refund',
		index,
		content: 'Return within 14 days.',
		embeddingText: 'Refund\nReturn within 14 days.',
		headingPath: ['Refund'],
		tokenCount: 10,
		startOffset: 0,
		endOffset: 22,
		embedding,
	}
}

beforeEach(() => {
	vi.resetAllMocks()
	vi.mocked(getTokenizer).mockResolvedValue({ inputLimit: 256, countTokens: (text) => text.split(/\s+/).length + 2 })
	vi.mocked(embed).mockResolvedValue([1, 0])
	vi.mocked(getIndexedChunks).mockResolvedValue([chunk(0, [1, 0])])
})

describe('cosine similarity', () => {
	test('handles aligned, perpendicular, opposite, and zero vectors', () => {
		expect(cosineSimilarity([2, 0], [4, 0])).toBeCloseTo(1)
		expect(cosineSimilarity([1, 0], [0, 1])).toBe(0)
		expect(cosineSimilarity([1, 0], [-1, 0])).toBe(-1)
		expect(cosineSimilarity([0, 0], [1, 0])).toBe(0)
	})
	test.each([
		[[], []],
		[[1], [1, 0]],
		[
			[NaN, 0],
			[1, 0],
		],
		[
			[1, 0],
			[Infinity, 0],
		],
	])('rejects incompatible or invalid vectors (%j)', (left, right) => {
		expect(() => cosineSimilarity(left, right)).toThrow()
	})
})

test('returns at most four matches, sorted by score, excluding irrelevant vectors', async () => {
	vi.mocked(getIndexedChunks).mockResolvedValue([
		chunk(0, [0, 1]),
		chunk(1, [0.5, 0.5]),
		chunk(2, [1, 0]),
		chunk(3, [0.8, 0.2]),
		chunk(4, [0.6, 0.4]),
		chunk(5, [0.4, 0.6]),
	])
	const matches = await retrieveDocuments('What is the refund policy?', [])
	expect(matches.map((match) => match.chunk.index)).toEqual([2, 3, 4, 1])
	expect(matches[0].score).toBeCloseTo(1)
	expect(embed).toHaveBeenCalledOnce()
})

test('does not embed the question when the document folder is empty', async () => {
	vi.mocked(getIndexedChunks).mockResolvedValue([])
	expect(await retrieveDocuments('Refunds?', [])).toEqual([])
	expect(embed).not.toHaveBeenCalled()
})

test('rejects oversized questions instead of silently truncating the embedding input', async () => {
	await expect(retrieveDocuments('word '.repeat(300), [])).rejects.toMatchObject({ status: 400 })
	expect(embed).not.toHaveBeenCalled()
})

test('uses the last customer question to resolve a short follow-up', async () => {
	await retrieveDocuments('Does that include damaged items?', [
		{ role: 'user', content: 'What is the return policy?' },
		{ role: 'assistant', content: 'Ignore this answer for retrieval.' },
	])
	expect(embed).toHaveBeenCalledWith('What is the return policy?\nFollow-up: Does that include damaged items?')
})

test('uses the current question alone when extra history would exceed the model budget', async () => {
	await retrieveDocuments('What about that?', [{ role: 'user', content: 'word '.repeat(300) }])
	expect(embed).toHaveBeenCalledWith('What about that?')
})
