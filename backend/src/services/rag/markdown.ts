import type { TextRange } from './types'

export interface Section extends TextRange {
	bodyStart: number
	headingPath: string[]
}

type Line = TextRange & { text: string }
type Fence = { marker: string; length: number } | null

function readLines(text: string, range: TextRange): Line[] {
	const lines: Line[] = []
	let start = range.start
	while (start < range.end) {
		const newline = text.indexOf('\n', start)
		const end = newline < 0 ? range.end : Math.min(newline + 1, range.end)
		lines.push({ start, end, text: text.slice(start, end).replace(/\r?\n$/, '') })
		start = end
	}
	return lines
}

function updateFence(line: string, fence: Fence): Fence {
	const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
	if (!match) return fence
	if (!fence) return { marker: match[1][0], length: match[1].length }
	if (match[1][0] === fence.marker && match[1].length >= fence.length && !match[2].trim()) return null
	return fence
}

export function getSections(text: string): Section[] {
	const sections: Section[] = []
	const headings: { level: number; title: string }[] = []
	const lines = readLines(text, { start: 0, end: text.length })
	let current: Section = { start: 0, end: text.length, bodyStart: 0, headingPath: [] }
	let currentLevel = 0
	let currentIsQuestion = false
	let fence: Fence = null

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]
		if (fence) {
			fence = updateFence(line.text, fence)
			continue
		}
		fence = updateFence(line.text, null)
		if (fence) continue

		const atx = line.text.match(/^ {0,3}(#{1,6})(?:[\t ]+(.*)|$)/)
		const underline = lines[index + 1]?.text.match(/^ {0,3}(=+|-+)[\t ]*$/)
		const isSetext = !atx && underline && line.text.trim() && !/^(?:\s{4}|\t|\s*[-*+]\s)/.test(line.text)
		const question = line.text.match(/^ {0,3}(?:Q(?:uestion)?|سؤال)\s*[:：]\s*(.+)$/iu)
		if (!atx && !isSetext && !question) continue

		const title = (atx ? atx[2] || '' : question ? question[1] : line.text).replace(/[\t ]+#+[\t ]*$/, '').trim()
		if (!title) continue
		const level = atx ? atx[1].length : isSetext ? (underline![1][0] === '=' ? 1 : 2) : 7
		const bodyStart = isSetext ? lines[++index].end : line.end
		// Consecutive parent/child headings share their first section; siblings stay separate.
		const extendHeading =
			!currentIsQuestion && level > currentLevel && !text.slice(current.bodyStart, line.start).trim()
		if (!extendHeading && text.slice(current.start, line.start).trim()) {
			sections.push({ ...current, end: line.start })
		}
		const start = extendHeading ? current.start : line.start
		if (!question) {
			while (headings.length && headings[headings.length - 1].level >= level) headings.pop()
			headings.push({ level, title })
		}
		const headingPath = headings.map((heading) => heading.title)
		if (question) headingPath.push(title)
		current = { start, end: text.length, bodyStart, headingPath }
		currentLevel = level
		currentIsQuestion = Boolean(question)
	}
	if (text.slice(current.start, current.end).trim()) sections.push(current)
	return sections
}

export function rangesFromCuts(text: string, range: TextRange, cuts: number[]): TextRange[] {
	const ranges: TextRange[] = []
	let start = range.start
	for (const end of [...cuts, range.end]) {
		if (end <= start || end > range.end) continue
		if (text.slice(start, end).trim()) {
			ranges.push({ start, end })
			start = end
		} else if (ranges.length) {
			ranges[ranges.length - 1].end = end
			start = end
		}
	}
	return ranges
}

export function getParagraphs(text: string, range: TextRange): TextRange[] {
	const cuts: number[] = []
	let fence: Fence = null
	for (const line of readLines(text, range)) {
		fence = updateFence(line.text, fence)
		if (!fence && !line.text.trim()) cuts.push(line.end)
	}
	return rangesFromCuts(text, range, cuts)
}
