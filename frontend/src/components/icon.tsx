type IconName = 'search' | 'chevron'

export default function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
	const paths: Record<IconName, string> = {
		search: 'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
		chevron: 'M7 10l5 5 5-5',
	}
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={paths[name]} />
		</svg>
	)
}
