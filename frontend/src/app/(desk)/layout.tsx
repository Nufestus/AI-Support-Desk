import Navbar from '@/components/navbar'
import AuthGate from '@/components/auth-gate'

export default function DeskLayout({ children }: { children: React.ReactNode }) {
	return (
		<AuthGate>
			<Navbar />
			{children}
		</AuthGate>
	)
}
