import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import { chunkDocument, DEFAULT_CHUNK_CONFIG } from '../src/services/rag/chunking'
import { loadDocuments } from '../src/services/rag/documents'
import { getTokenizer } from '../src/services/rag/tokenizer'
import type { Chunk, ChunkConfig, Document, TextTokenizer } from '../src/services/rag/types'

let tokenizer: TextTokenizer
const temporaryDirectories: string[] = []

beforeAll(async () => {
	tokenizer = await getTokenizer()
}, 120000)

afterEach(async () => {
	for (const directory of temporaryDirectories) await rm(directory, { recursive: true, force: true })
	temporaryDirectories.length = 0
})

async function temporaryDirectory() {
	const directory = await mkdtemp(join(tmpdir(), 'support-rag-'))
	temporaryDirectories.push(directory)
	return directory
}

function document(content: string): Document {
	return { id: 'example', filename: 'example.md', content }
}

// Verify the externally useful guarantees against the original source and real tokenizer.
function verifyChunks(source: Document, chunks: Chunk[], config = DEFAULT_CHUNK_CONFIG) {
	const covered = new Uint8Array(source.content.length)
	let previousStart = -1
	let previousEnd = -1
	for (const [index, chunk] of chunks.entries()) {
		expect(chunk.documentId).toBe(source.id)
		expect(chunk.index).toBe(index)
		expect(chunk.startOffset).toBeGreaterThanOrEqual(previousStart)
		expect(chunk.endOffset).toBeGreaterThan(previousEnd)
		expect(chunk.endOffset).toBeGreaterThan(chunk.startOffset)
		expect(chunk.endOffset).toBeLessThanOrEqual(source.content.length)
		expect(chunk.content).toBe(source.content.slice(chunk.startOffset, chunk.endOffset))
		expect(chunk.content.trim()).not.toBe('')
		expect(chunk.embeddingText.trim()).not.toBe('')
		expect(chunk.tokenCount).toBe(tokenizer.countTokens(chunk.embeddingText))
		expect(chunk.tokenCount).toBeLessThanOrEqual(config.maxSize)
		expect(chunk.tokenCount).toBeLessThanOrEqual(tokenizer.inputLimit)
		for (const boundary of [chunk.startOffset, chunk.endOffset]) {
			const code = source.content.charCodeAt(boundary)
			expect(code >= 0xdc00 && code <= 0xdfff).toBe(false)
		}
		covered.fill(1, chunk.startOffset, chunk.endOffset)
		previousStart = chunk.startOffset
		previousEnd = chunk.endOffset
	}
	for (let index = 0; index < source.content.length; index++) {
		if (/\S/u.test(source.content[index])) expect(covered[index], `Lost source character at ${index}`).toBe(1)
	}
}

describe('Markdown document loading', () => {
	test('loads UTF-8 unchanged in deterministic filename order and ignores other files and folders', async () => {
		const directory = await temporaryDirectory()
		await writeFile(join(directory, 'z.MD'), '# Français\r\nÉté مرحبًا 🙂\r\n', 'utf8')
		await writeFile(join(directory, 'a.md'), '')
		await writeFile(join(directory, 'ignore.txt'), 'not Markdown')
		await mkdir(join(directory, 'nested.md'))
		expect(await loadDocuments(directory)).toEqual([
			{ id: 'a', filename: 'a.md', content: '' },
			{ id: 'z', filename: 'z.MD', content: '# Français\r\nÉté مرحبًا 🙂\r\n' },
		])
	})

	test('accepts an empty directory and reports a missing directory with its cause', async () => {
		const directory = await temporaryDirectory()
		expect(await loadDocuments(directory)).toEqual([])
		await expect(loadDocuments(join(directory, 'missing'))).rejects.toMatchObject({
			message: expect.stringContaining('Cannot read knowledge base directory'),
			cause: { code: 'ENOENT' },
		})
	})

	test('rejects ambiguous document identifiers', async () => {
		const directory = await temporaryDirectory()
		await writeFile(join(directory, 'same.md'), 'One')
		await writeFile(join(directory, 'same.MD'), 'Two')
		await expect(loadDocuments(directory)).rejects.toThrow('Duplicate document identifier "same"')
	})

	test('loads the seven real documents and chunks their complete contents', async () => {
		const documents = await loadDocuments()
		expect(documents).toHaveLength(7)
		for (const source of documents) {
			expect(source.content.length).toBeGreaterThan(1000)
			verifyChunks(source, chunkDocument(source, tokenizer))
		}
	}, 20000)
})

describe('MiniLM tokenizer', () => {
	test('reuses one initialization, includes special tokens, and never truncates counts', async () => {
		expect(await getTokenizer()).toBe(tokenizer)
		expect(tokenizer.inputLimit).toBe(256)
		expect(tokenizer.countTokens('')).toBe(2)
		expect(tokenizer.countTokens('parcel', false)).toBe(1)
		expect(tokenizer.countTokens('parcel')).toBe(3)
		expect(tokenizer.countTokens('parcel '.repeat(600))).toBe(602)
	})
})

describe('structural and recursive chunking', () => {
	test.each(['', '  \t\r\n\n'])('produces no chunks for empty or whitespace-only text (%j)', (text) => {
		expect(chunkDocument(document(text), tokenizer)).toEqual([])
	})

	test('keeps a small unheaded document exactly as supplied', () => {
		const source = document('  Bonjour, été.\r\nمرحبا بالعالم 🙂\r\n')
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks).toHaveLength(1)
		expect(chunks[0].content).toBe(source.content)
		expect(chunks[0].embeddingText).toBe(source.content)
		expect(chunks[0].headingPath).toEqual([])
		verifyChunks(source, chunks)
	})

	test('retains nested and consecutive headings without mixing sibling sections', () => {
		const source = document(
			'# Policy\n\n## Returns\n### Eligibility\nUnused only.\n\n## Shipping\nFive business days.\n',
		)
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks.map((chunk) => chunk.headingPath)).toEqual([
			['Policy', 'Returns', 'Eligibility'],
			['Policy', 'Shipping'],
		])
		expect(chunks[0].embeddingText).toBe('Policy > Returns > Eligibility\nUnused only.\n\n')
		expect(chunks[1].content).not.toContain('Unused')
		verifyChunks(source, chunks)
	})

	test('supports preambles, Setext headings, heading-only sections, and CRLF', () => {
		const source = document(
			'Preamble.\r\n\r\nPolicy\r\n======\r\n\r\nReturns\r\n-------\r\nUse support.\r\n## Empty\r\n## Next\r\nEnd.',
		)
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks.map((chunk) => chunk.headingPath)).toEqual([
			[],
			['Policy', 'Returns'],
			['Policy', 'Empty'],
			['Policy', 'Next'],
		])
		verifyChunks(source, chunks)
	})

	test('keeps small paragraphs and a contiguous list intact while splitting an oversized section', () => {
		const paragraph =
			'Keep every accessory with the unused product and contact support before arranging a return.\n\n'
		const list = '- Keep the box.\n- Include the order number.\n- Retain your receipt.\n\n'
		const source = document('# Returns\n\n' + paragraph.repeat(8) + list)
		const config = { targetSize: 25, maxSize: 55, overlap: 0 }
		const chunks = chunkDocument(source, tokenizer, config)
		for (
			let offset = source.content.indexOf(paragraph);
			offset >= 0;
			offset = source.content.indexOf(paragraph, offset + paragraph.length)
		) {
			expect(
				chunks.some((chunk) => chunk.startOffset <= offset && chunk.endOffset >= offset + paragraph.length),
			).toBe(true)
		}
		expect(chunks.some((chunk) => chunk.content.includes(list))).toBe(true)
		verifyChunks(source, chunks, config)
	})

	test('merges small related paragraphs instead of forcing a chunk per paragraph', () => {
		const source = document('# Shipping\n\nKeep receipts.\n\nContact support.\n\nWait for confirmation.')
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks).toHaveLength(1)
		verifyChunks(source, chunks)
	})

	test('preserves FAQ question-answer pairs and their question context', () => {
		const source = document(
			'# FAQ\n\nQ: Can I return this?\nA: Contact support within 14 days.\n\nQ: Where is my parcel?\nA: Ask support for verified tracking.\n',
		)
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks).toHaveLength(2)
		expect(chunks[0].headingPath).toEqual(['FAQ', 'Can I return this?'])
		expect(chunks[0].content).toContain('A: Contact support')
		expect(chunks[1].headingPath).toEqual(['FAQ', 'Where is my parcel?'])
		expect(chunks[1].content).not.toContain('14 days')
		verifyChunks(source, chunks)
	})

	test.each(['```', '~~~'])('ignores heading-like lines inside %s fences', (fence) => {
		const source = document(
			`# Guide\n\n${fence}md\n# Not a heading\n\nQ: Also code\n${fence}\n\n## Real section\nHello.\n`,
		)
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks.map((chunk) => chunk.headingPath)).toEqual([['Guide'], ['Guide', 'Real section']])
		verifyChunks(source, chunks)
	})

	test.each([
		'Without sentence punctuation '.repeat(250),
		'Ceci est une phrase très longue avec des caractères accentués et des mots différents, '.repeat(70) + '.',
		'يمكن للعميل التواصل مع فريق الدعم لمعرفة سياسة الشحن والاسترجاع '.repeat(70),
		'🙂👩🏽‍💻✨ '.repeat(200),
		'```txt\n# pretend heading\n' + 'long code content '.repeat(160) + '\n```',
	])(
		'preserves oversized paragraphs, sentences, multilingual text and fences (case %#)',
		(text) => {
			const source = document('# Source\r\n\r\n' + text)
			const config = { targetSize: 35, maxSize: 55, overlap: 8 }
			const chunks = chunkDocument(source, tokenizer, config)
			expect(chunks.length).toBeGreaterThan(1)
			verifyChunks(source, chunks, config)
		},
		15000,
	)

	test('falls back to token-budgeted source boundaries inside a long word', () => {
		const source = document('antidisestablishmentarianism'.repeat(3))
		const config = { targetSize: 5, maxSize: 7, overlap: 0 }
		expect(tokenizer.countTokens(source.content)).toBeGreaterThan(config.maxSize)
		const chunks = chunkDocument(source, tokenizer, config)
		expect(chunks.length).toBeGreaterThan(1)
		expect(chunks.map((chunk) => chunk.content).join('')).toBe(source.content)
		verifyChunks(source, chunks, config)
	})

	test('does not destroy a very long word that WordPiece represents as an unknown token', () => {
		const source = document('é'.repeat(2000))
		const chunks = chunkDocument(source, tokenizer)
		expect(chunks).toHaveLength(1)
		verifyChunks(source, chunks)
	})

	test('rejects heading context that leaves no room instead of dropping text', () => {
		const source = document('# ' + 'heading '.repeat(30) + '\nBody')
		expect(() => chunkDocument(source, tokenizer, { targetSize: 8, maxSize: 12, overlap: 0 })).toThrow(
			'Heading context',
		)
	})
})

describe('overlap and termination', () => {
	const text = '# Returns\n\n' + 'Keep the original packaging. Contact support before returning the item. '.repeat(35)

	test('repeats a bounded source suffix within the section and keeps every chunk advancing', () => {
		const source = document(text + '\n\n## Exceptions\nPersonalized items require individual review.')
		const config = { targetSize: 26, maxSize: 42, overlap: 8 }
		const chunks = chunkDocument(source, tokenizer, config)
		let overlaps = 0
		for (let index = 1; index < chunks.length; index++) {
			const previous = chunks[index - 1]
			const current = chunks[index]
			if (current.startOffset < previous.endOffset) {
				overlaps++
				expect(current.headingPath).toEqual(previous.headingPath)
				const shared = source.content.slice(current.startOffset, previous.endOffset)
				expect(tokenizer.countTokens(shared, false)).toBeLessThanOrEqual(config.overlap)
				expect(['Keep the original packaging.', 'Contact support before returning the item.']).toContain(
					shared.trim(),
				)
			}
		}
		expect(overlaps).toBeGreaterThan(0)
		verifyChunks(source, chunks, config)
	})

	test('allows zero overlap and a final chunk below the target', () => {
		const source = document(text + ' Final note.')
		const config = { targetSize: 26, maxSize: 42, overlap: 0 }
		const chunks = chunkDocument(source, tokenizer, config)
		for (let index = 1; index < chunks.length; index++)
			expect(chunks[index].startOffset).toBe(chunks[index - 1].endOffset)
		expect(chunks.at(-1)!.tokenCount).toBeLessThan(config.targetSize)
		verifyChunks(source, chunks, config)
	})

	test('reduces overlap when a whole next paragraph consumes the available budget', () => {
		const paragraph = 'Contact support with the order number before returning your unused product.\n\n'
		const source = document(paragraph.repeat(6))
		const budget = tokenizer.countTokens(paragraph)
		const config = { targetSize: budget - 1, maxSize: budget, overlap: 10 }
		const chunks = chunkDocument(source, tokenizer, config)
		expect(chunks).toHaveLength(6)
		for (let index = 1; index < chunks.length; index++)
			expect(chunks[index].startOffset).toBe(chunks[index - 1].endOffset)
		verifyChunks(source, chunks, config)
	})

	test('terminates with overlap near maxSize, including varied Unicode and punctuation', () => {
		for (let trial = 0; trial < 16; trial++) {
			const source = document(
				'# Guide\n\n' +
					['Été et remboursement. ', 'مرحبا بالعالم! ', 'parcel 🙂 ', 'word '.repeat(12)][trial % 4].repeat(
						24,
					),
			)
			const config = { targetSize: 8, maxSize: 24 + trial, overlap: 23 + trial }
			const chunks = chunkDocument(source, tokenizer, config)
			expect(chunks.length).toBeLessThan(source.content.length)
			verifyChunks(source, chunks, config)
		}
	}, 15000)
})

describe('configuration validation', () => {
	test.each([
		{ targetSize: 0 },
		{ targetSize: -1 },
		{ targetSize: 221 },
		{ targetSize: 1.5 },
		{ maxSize: 0 },
		{ maxSize: 257 },
		{ maxSize: NaN },
		{ maxSize: Infinity },
		{ overlap: -1 },
		{ overlap: 220 },
		{ overlap: 221 },
		{ overlap: 0.5 },
		{ overlap: undefined },
	])('rejects invalid settings even for empty text (%j)', (overrides) => {
		const config = { ...DEFAULT_CHUNK_CONFIG, ...overrides } as ChunkConfig
		expect(() => chunkDocument(document(''), tokenizer, config)).toThrow()
	})
})
