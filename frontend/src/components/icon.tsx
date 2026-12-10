type IconName =
	| 'orders'
	| 'chat'
	| 'search'
	| 'filter'
	| 'calendar'
	| 'chevron'
	| 'pin'
	| 'lock'
	| 'user'
	| 'logout'
	| 'check'
	| 'box'

export default function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
	const paths: Record<IconName, string> = {
		orders: 'M4 7h16v14H4z M3 3h18v4H3z M10 11h4',
		chat: 'M4 3h16v13H9l-5 5z M8 7h8 M8 11h5',
		search: 'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
		filter: 'M4 6h16 M7 12h10 M10 18h4',
		calendar: 'M4 5h16v16H4z M4 10h16 M8 2v6 M16 2v6',
		chevron: 'M7 10l5 5 5-5',
		pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
		lock: 'M5 10h14v12H5z M8 10V6a4 4 0 0 1 8 0v4 M12 15v3',
		user: 'M4 22v-3a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3 M16 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
		logout: 'M14 4h6v16h-6 M3 12h12 M9 6l6 6-6 6',
		check: 'M5 12l4 4L19 6',
		box: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7 4l10 6',
	}

	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.4"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={paths[name]} />
		</svg>
	)
}
