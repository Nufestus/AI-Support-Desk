import type { Metadata } from 'next'
import SkipLink from '@/components/skip-link'
import './globals.css'

export const metadata: Metadata = {
	title: 'Relay | Orders & Support',
	description: 'Your order history and support conversations in one workspace.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
	return (
		<html lang="en">
			<body>
				<SkipLink />
				{children}
			</body>
		</html>
	)
}
