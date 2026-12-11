import { performance } from 'node:perf_hooks'
import { chunkDocument, DEFAULT_CHUNK_CONFIG } from '../services/rag/chunking'
import { loadDocuments } from '../services/rag/documents'
import { getTokenizer, TOKENIZER_MODEL } from '../services/rag/tokenizer'

async function main() {
	const start = performance.now()
	const documents = await loadDocuments()
	const tokenizer = await getTokenizer()
	const sizes: number[] = []
	let violations = 0
	console.log(`Tokenizer: ${TOKENIZER_MODEL} (model input limit: ${tokenizer.inputLimit})`)
	console.log(
		`Target: ${DEFAULT_CHUNK_CONFIG.targetSize}; maximum: ${DEFAULT_CHUNK_CONFIG.maxSize}; overlap: ${DEFAULT_CHUNK_CONFIG.overlap}\n`,
	)
	for (const document of documents) {
		const chunks = chunkDocument(document, tokenizer)
		console.log(`Document: ${document.filename}`)
		console.log(`Original token count: ${tokenizer.countTokens(document.content)}`)
		console.log(`Generated chunks: ${chunks.length}`)
		for (const chunk of chunks) {
			sizes.push(chunk.tokenCount)
			if (chunk.tokenCount > DEFAULT_CHUNK_CONFIG.maxSize || chunk.tokenCount > tokenizer.inputLimit) violations++
			console.log('\n----------------------------------------')
			console.log(`Chunk ${chunk.index}`)
			console.log(`Section: ${chunk.headingPath.join(' > ') || '(no heading)'}`)
			console.log(`Tokens (complete embedding input): ${chunk.tokenCount}`)
			console.log(`Offsets (UTF-16): [${chunk.startOffset}, ${chunk.endOffset})\n`)
			console.log(chunk.content)
		}
		console.log()
	}
	const total = sizes.reduce((sum, size) => sum + size, 0)
	console.log('Summary')
	console.log(`Documents processed: ${documents.length}`)
	console.log(`Chunks generated: ${sizes.length}`)
	console.log(`Average chunk size: ${sizes.length ? (total / sizes.length).toFixed(1) : 0}`)
	console.log(`Minimum chunk size: ${sizes.length ? Math.min(...sizes) : 0}`)
	console.log(`Maximum chunk size: ${sizes.length ? Math.max(...sizes) : 0}`)
	console.log(`Processing time: ${(performance.now() - start).toFixed(1)} ms`)
	console.log(`Chunks exceeding token limits: ${violations}`)
	if (violations) process.exitCode = 1
}

main().catch((error: unknown) => {
	console.error(error)
	process.exitCode = 1
})
