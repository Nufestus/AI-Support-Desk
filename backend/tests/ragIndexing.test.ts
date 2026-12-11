import { beforeEach, describe, expect, test, vi } from 'vitest'
import { loadDocuments } from '../src/services/rag/documents'
import { embed } from '../src/services/rag/embedding'
import type { Document } from '../src/services/rag/types'

vi.mock('../src/services/rag/documents', () => ({ loadDocuments: vi.fn() }))
vi.mock('../src/services/rag/embedding', () => ({ embed: vi.fn() }))

let getIndexedChunks: typeof import('../src/services/rag/indexing').getIndexedChunks

const refund: Document = {
	id: 'refund',
	filename: 'refund.md',
	content: '# Refund\n\nReturn within 14 days.',
}
const shipping: Document = {
	id: 'shipping',
	filename: 'shipping.md',
	content: '# Shipping\n\nDelivery takes five days.',
}

beforeEach(async () => {
	vi.resetModules()
	vi.resetAllMocks()
	vi.mocked(loadDocuments).mockResolvedValue([refund, shipping])
	vi.mocked(embed).mockImplementation(async (text) => [text.length, 1])
	getIndexedChunks = (await import('../src/services/rag/indexing')).getIndexedChunks
})

describe('in-memory document embeddings', () => {
	test('embeds heading-aware text and returns vectors with the source metadata', async () => {
		expect(embed).not.toHaveBeenCalled()
		const chunks = await getIndexedChunks()
		expect(chunks).toHaveLength(2)
		expect(embed).toHaveBeenCalledWith('Refund\n\nReturn within 14 days.')
		expect(chunks[0]).toMatchObject({
			documentId: 'refund',
			index: 0,
			content: refund.content,
			headingPath: ['Refund'],
			startOffset: 0,
			endOffset: refund.content.length,
			embedding: ['Refund\n\nReturn within 14 days.'.length, 1],
		})
	})

	test('rechecks file content but reuses embeddings when the contents are identical', async () => {
		const first = await getIndexedChunks()
		vi.mocked(loadDocuments).mockResolvedValue([{ ...refund }, { ...shipping }])
		const second = await getIndexedChunks()

		expect(loadDocuments).toHaveBeenCalledTimes(2)
		expect(embed).toHaveBeenCalledTimes(2)
		expect(second[0].embedding).toBe(first[0].embedding)
		expect(second[1].embedding).toBe(first[1].embedding)
	})

	test('recalculates only the changed file, including edits that keep the same file size', async () => {
		const first = await getIndexedChunks()
		const changed = { ...refund, content: refund.content.replace('14', '30') }
		vi.mocked(loadDocuments).mockResolvedValue([changed, shipping])
		const second = await getIndexedChunks()

		expect(embed).toHaveBeenCalledTimes(3)
		expect(second[0].content).toContain('30 days')
		expect(second[0].embedding).not.toBe(first[0].embedding)
		expect(second[1].embedding).toBe(first[1].embedding)
	})

	test('embeds new files without rebuilding existing ones', async () => {
		vi.mocked(loadDocuments).mockResolvedValue([refund])
		const first = await getIndexedChunks()
		vi.mocked(loadDocuments).mockResolvedValue([refund, shipping])
		const second = await getIndexedChunks()

		expect(embed).toHaveBeenCalledTimes(2)
		expect(second).toHaveLength(2)
		expect(second[0].embedding).toBe(first[0].embedding)
	})

	test('evicts removed files so reintroducing one builds it again', async () => {
		vi.mocked(loadDocuments).mockResolvedValue([refund])
		await getIndexedChunks()
		vi.mocked(loadDocuments).mockResolvedValue([])
		expect(await getIndexedChunks()).toEqual([])
		vi.mocked(loadDocuments).mockResolvedValue([refund])
		expect(await getIndexedChunks()).toHaveLength(1)
		expect(embed).toHaveBeenCalledTimes(2)
	})

	test('removes embeddings when a file becomes empty and leaves unchanged empty files cached', async () => {
		vi.mocked(loadDocuments).mockResolvedValue([refund])
		await getIndexedChunks()
		vi.mocked(loadDocuments).mockResolvedValue([{ ...refund, content: ' \n\t' }])
		expect(await getIndexedChunks()).toEqual([])
		expect(await getIndexedChunks()).toEqual([])
		expect(embed).toHaveBeenCalledTimes(1)
	})

	test('shares an in-progress refresh across concurrent callers', async () => {
		const first = getIndexedChunks()
		const second = getIndexedChunks()
		expect(first).toBe(second)
		const [firstChunks, secondChunks] = await Promise.all([first, second])
		expect(firstChunks).toBe(secondChunks)
		expect(loadDocuments).toHaveBeenCalledTimes(1)
		expect(embed).toHaveBeenCalledTimes(2)
	})

	test('retries a failed rebuild without keeping a partially embedded file', async () => {
		const twoSections = { ...refund, content: '# Refund\n\n## Window\n14 days.\n\n## Condition\nUnused.' }
		vi.mocked(loadDocuments).mockResolvedValue([twoSections])
		await getIndexedChunks()
		expect(embed).toHaveBeenCalledTimes(2)

		const changed = { ...twoSections, content: twoSections.content.replace('14', '30') }
		vi.mocked(loadDocuments).mockResolvedValue([changed])
		vi.mocked(embed).mockResolvedValueOnce([1, 2]).mockRejectedValueOnce(new Error('Inference failed'))
		await expect(getIndexedChunks()).rejects.toThrow('Inference failed')

		const retried = await getIndexedChunks()
		expect(retried).toHaveLength(2)
		expect(retried[0].content).toContain('30 days')
		expect(embed).toHaveBeenCalledTimes(6)
	})

	test('reports loading errors and allows the next refresh to retry', async () => {
		const first = await getIndexedChunks()
		vi.mocked(loadDocuments).mockRejectedValueOnce(new Error('Cannot read directory'))
		await expect(getIndexedChunks()).rejects.toThrow('Cannot read directory')
		const retried = await getIndexedChunks()
		expect(retried).toEqual(first)
		expect(embed).toHaveBeenCalledTimes(2)
	})
})
