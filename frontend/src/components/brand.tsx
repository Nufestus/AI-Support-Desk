import Link from 'next/link'

export default function Brand() {
	return (
		<Link href="/" aria-label="Relay home" className="brand">
			Relay<span aria-hidden="true">.</span>
		</Link>
	)
}
