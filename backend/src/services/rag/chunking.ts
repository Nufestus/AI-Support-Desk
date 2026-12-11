import { getParagraphs, getSections, rangesFromCuts, type Section } from './markdown'
import type { Chunk, ChunkConfig, Document, TextRange, TextTokenizer } from './types'

export const DEFAULT_CHUNK_CONFIG: ChunkConfig = { targetSize: 180, maxSize: 220, overlap: 30 }

const sentenceSegmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })
const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' })

function validateConfig(config: ChunkConfig, tokenizer: TextTokenizer) {
	for (const name of ['targetSize', 'maxSize', 'overlap'] as const) {
		const value = config[name]
		if (!Number.isSafeInteger(value)) throw new Error(`${name} must be a finite integer.`)
	}
	if (config.targetSize <= 0 || config.maxSize <= 0) throw new Error('Chunk sizes must be positive.')
	if (config.targetSize > config.maxSize) throw new Error('targetSize cannot exceed maxSize.')
	if (config.overlap < 0 || config.overlap >= config.maxSize)
		throw new Error('overlap must be at least 0 and less than maxSize.')
	if (config.maxSize > tokenizer.inputLimit)
		throw new Error(`maxSize cannot exceed the model input limit of ${tokenizer.inputLimit} tokens.`)
}

function embeddingText(text: string, section: Section, range: TextRange): string {
	const context = section.headingPath.join(' > ')
	const body = text.slice(Math.max(range.start, section.bodyStart), range.end)
	return context ? context + (body.trim() ? '\n' + body : '') : body
}

function segmentRanges(text: string, range: TextRange, segmenter: Intl.Segmenter): TextRange[] {
	const cuts: number[] = []
	for (const segment of segmenter.segment(text.slice(range.start, range.end))) {
		cuts.push(range.start + segment.index + segment.segment.length)
	}
	return rangesFromCuts(text, range, cuts)
}

function splitByTokens(text: string, range: TextRange, fits: (range: TextRange) => boolean): TextRange[] {
	// Never decode tokens to reconstruct text: WordPiece lowercases and removes accents.
	const offsets = [range.start]
	let offset = range.start
	for (const character of text.slice(range.start, range.end)) {
		offset += character.length
		offsets.push(offset)
	}
	const ranges: TextRange[] = []
	let start = 0
	while (start < offsets.length - 1) {
		let best = start
		let step = 1
		let upper = Math.min(start + step, offsets.length - 1)
		while (fits({ start: offsets[start], end: offsets[upper] })) {
			best = upper
			if (upper === offsets.length - 1) break
			step *= 2
			upper = Math.min(start + step, offsets.length - 1)
		}
		let low = best + 1
		let high = upper - 1
		while (low <= high) {
			const middle = Math.floor((low + high) / 2)
			if (fits({ start: offsets[start], end: offsets[middle] })) {
				best = middle
				low = middle + 1
			} else high = middle - 1
		}
		if (best === start)
			throw new Error(
				`No token budget remains for text at UTF-16 offset ${offsets[start]}. Shorten headings or increase maxSize.`,
			)
		ranges.push({ start: offsets[start], end: offsets[best] })
		start = best
	}
	return ranges
}

function splitRecursively(text: string, range: TextRange, fits: (range: TextRange) => boolean, level = 0): TextRange[] {
	if (fits(range)) return [range]
	if (level === 3) return splitByTokens(text, range, fits)
	const parts =
		level === 0
			? getParagraphs(text, range)
			: segmentRanges(text, range, level === 1 ? sentenceSegmenter : wordSegmenter)
	const result: TextRange[] = []
	for (const part of parts) {
		for (const smaller of splitRecursively(text, part, fits, level + 1)) result.push(smaller)
	}
	return result
}

function overlapStart(
	text: string,
	section: Section,
	previous: TextRange,
	next: TextRange,
	config: ChunkConfig,
	tokenizer: TextTokenizer,
): number {
	if (!config.overlap) return next.start
	const start = Math.max(previous.start, section.bodyStart)
	if (start >= previous.end) return next.start
	const source = text.slice(start, previous.end)
	for (const segmenter of [sentenceSegmenter, wordSegmenter]) {
		for (const segment of segmenter.segment(source)) {
			const candidate = start + segment.index
			const suffix = text.slice(candidate, previous.end)
			if (!suffix.trim() || tokenizer.countTokens(suffix, false) > config.overlap) continue
			if (
				tokenizer.countTokens(embeddingText(text, section, { start: candidate, end: next.end })) <=
				config.maxSize
			)
				return candidate
		}
	}
	return next.start
}

export function chunkDocument(
	document: Document,
	tokenizer: TextTokenizer,
	config: ChunkConfig = DEFAULT_CHUNK_CONFIG,
): Chunk[] {
	validateConfig(config, tokenizer)
	const chunks: Chunk[] = []
	const text = document.content
	if (!text.trim()) return chunks

	for (const section of getSections(text)) {
		const fits = (range: TextRange) => tokenizer.countTokens(embeddingText(text, section, range)) <= config.maxSize
		if (tokenizer.countTokens(section.headingPath.join(' > ')) > config.maxSize) {
			throw new Error(
				`Heading context in document "${document.id}" exceeds maxSize: ${section.headingPath.join(' > ')}`,
			)
		}
		const units = splitRecursively(text, section, fits)
		let current: TextRange | undefined
		const emit = (range: TextRange) => {
			const prepared = embeddingText(text, section, range)
			const tokenCount = tokenizer.countTokens(prepared)
			if (tokenCount > config.maxSize || tokenCount > tokenizer.inputLimit)
				throw new Error(`Chunk exceeds its token budget in document "${document.id}".`)
			chunks.push({
				documentId: document.id,
				index: chunks.length,
				content: text.slice(range.start, range.end),
				embeddingText: prepared,
				headingPath: [...section.headingPath],
				tokenCount,
				startOffset: range.start,
				endOffset: range.end,
			})
		}
		for (const unit of units) {
			if (!current) {
				current = { ...unit }
				continue
			}
			if (
				tokenizer.countTokens(embeddingText(text, section, current)) >= config.targetSize ||
				!fits({ start: current.start, end: unit.end })
			) {
				emit(current)
				current = { start: overlapStart(text, section, current, unit, config, tokenizer), end: unit.end }
			} else current.end = unit.end
		}
		if (current) emit(current)
	}
	return chunks
}
