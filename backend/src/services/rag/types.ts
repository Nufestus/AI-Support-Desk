export interface Document {
	id: string
	filename: string
	content: string
}

export interface ChunkConfig {
	targetSize: number
	maxSize: number
	overlap: number
}

export interface Chunk {
	documentId: string
	index: number
	content: string
	embeddingText: string
	headingPath: string[]
	tokenCount: number
	// Half-open UTF-16 indices: original.slice(startOffset, endOffset) === content.
	startOffset: number
	endOffset: number
}

export interface IndexedChunk extends Chunk {
	embedding: number[]
}

export interface RetrievedChunk {
	chunk: IndexedChunk
	score: number
}

export interface ChatHistoryMessage {
	role: string
	content: string
}

export interface SupportOrder {
	orderNumber: number
	status: string | null
	trackingNumber: string | null
	price: number | null
	dateCreated: Date | null
	dateUpdated: Date | null
	contents: { name: string; quantity: number }[]
	itemCount: number
}

export interface TextTokenizer {
	inputLimit: number
	countTokens(text: string, addSpecialTokens?: boolean): number
}

export interface TextRange {
	start: number
	end: number
}
