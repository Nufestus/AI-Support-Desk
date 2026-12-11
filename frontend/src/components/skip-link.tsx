'use client'

import type { MouseEvent } from 'react'

export default function SkipLink() {
	function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
		// Cached routes can keep an inactive main in the DOM.
		const content = Array.from(document.querySelectorAll<HTMLElement>('main')).find(
			(main) => main.getClientRects().length > 0,
		)
		if (!content) return
		event.preventDefault()
		content.tabIndex = -1
		content.focus({ preventScroll: true })
		content.scrollIntoView({ block: 'start' })
	}

	return (
		<a className="skip-link" href="#main" onClick={skipToContent}>
			Skip to content
		</a>
	)
}
