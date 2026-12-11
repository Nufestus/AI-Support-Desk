import { createHash } from 'node:crypto'
import { chunkDocument } from './chunking'
import { loadDocuments } from './documents'
import { embed } from './embedding'
import { getTokenizer } from './tokenizer'
import type { Document, IndexedChunk } from './types'

interface CachedDocument {
	contentHash: string
	chunks: IndexedChunk[]
}

const cachedDocuments = new Map<string, CachedDocument>()
let pendingIndex: Promise<IndexedChunk[]> | undefined

async function embedDocument(document: Document): Promise<IndexedChunk[]> {
	if (!document.content.trim()) {
		return []
	}
	const tokenizer = await getTokenizer()
	const chunks = chunkDocument(document, tokenizer)
	const indexedChunks: IndexedChunk[] = []

	for (const chunk of chunks) {
		const embedding = await embed(chunk.embeddingText)
		indexedChunks.push({ ...chunk, embedding })
	}
	return indexedChunks
}

async function refreshIndex(): Promise<IndexedChunk[]> {
	const documents = await loadDocuments()
	const currentFiles = new Set<string>()
	const indexedChunks: IndexedChunk[] = []

	for (const document of documents) {
		currentFiles.add(document.filename)
		const contentHash = createHash('sha256').update(document.content).digest('hex')
		let cachedDocument = cachedDocuments.get(document.filename)

		if (!cachedDocument || cachedDocument.contentHash !== contentHash) {
			const chunks = await embedDocument(document)
			// Replace this file only after all of its embeddings succeed.
			cachedDocument = { contentHash, chunks }
			cachedDocuments.set(document.filename, cachedDocument)
		}

		for (const chunk of cachedDocument.chunks) {
			indexedChunks.push(chunk)
		}
	}

	for (const filename of cachedDocuments.keys()) {
		if (!currentFiles.has(filename)) {
			cachedDocuments.delete(filename)
		}
	}
	return indexedChunks
}

export function getIndexedChunks(): Promise<IndexedChunk[]> {
	// Concurrent callers share the same refresh instead of embedding files twice.
	if (!pendingIndex) {
		pendingIndex = refreshIndex().finally(() => {
			pendingIndex = undefined
		})
	}
	return pendingIndex
}
