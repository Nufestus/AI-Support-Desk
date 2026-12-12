export function removePolicyReferences(content: string): string {
	// Older saved replies may contain references; keep those internal on reads too.
	const footer = content.search(
		/(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?(?:policy references|sources?|references)(?:\*\*)?\s*(?=:|\n|$)/i,
	)
	const answer = footer >= 0 ? content.slice(0, footer) : content
	return answer.replace(/[ \t]*\[\d+(?:\s*,\s*\d+)*\]/g, '').trim()
}
