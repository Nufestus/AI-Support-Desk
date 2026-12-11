import { readdir, readFile } from 'node:fs/promises'
import { extname, join, parse, resolve } from 'node:path'
import type { Document } from './types'

export const KNOWLEDGE_BASE_DIRECTORY = resolve(__dirname, '../../../knowledge-base')

export async function loadDocuments(directory = KNOWLEDGE_BASE_DIRECTORY): Promise<Document[]> {
	let entries
	try {
		entries = await readdir(directory, { withFileTypes: true })
	} catch (error) {
		throw new Error(`Cannot read knowledge base directory "${directory}".`, { cause: error })
	}

	const filenames = entries
		.filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.md')
		.map((entry) => entry.name)
		.sort()
	const documents: Document[] = []
	const ids = new Set<string>()

	for (const filename of filenames) {
		const id = parse(filename).name
		if (ids.has(id)) throw new Error(`Duplicate document identifier "${id}" in "${directory}".`)
		ids.add(id)
		try {
			const content = await readFile(join(directory, filename), 'utf8')
			documents.push({ id, filename, content })
		} catch (error) {
			throw new Error(`Cannot read knowledge base document "${join(directory, filename)}".`, { cause: error })
		}
	}
	return documents
}
