'use client'

import { createContext, useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ApiError, fetchWithAuth, type User } from '@/lib/api'

export const AuthContext = createContext<User | null>(null)

export default function AuthGate({ children }: { children: React.ReactNode }) {
	const router = useRouter()
	const pathname = usePathname()
	const [user, setUser] = useState<User | null>(null)
	const [error, setError] = useState('')
	const [retry, setRetry] = useState(0)

	useEffect(() => {
		const controller = new AbortController()

		function signOut() {
			setUser(null)
			router.replace('/login')
		}

		async function checkSession() {
			try {
				const currentUser = await fetchWithAuth<User>('/auth/me', { signal: controller.signal })

				if (!controller.signal.aborted) {
					setUser(currentUser)
					setError('')
				}
			} catch (error) {
				if (controller.signal.aborted) return

				setUser(null)

				if (error instanceof ApiError && error.status === 401) {
					signOut()
					return
				}

				setError('Unable to check your session. Please try again.')
			}
		}

		function handleStorage(event: StorageEvent) {
			if (event.key === 'auth:logout') signOut()
		}

		void checkSession()

		window.addEventListener('auth:unauthorized', signOut)
		window.addEventListener('auth:logout', signOut)
		window.addEventListener('storage', handleStorage)
		window.addEventListener('focus', checkSession)
		window.addEventListener('pageshow', checkSession)

		return () => {
			controller.abort()
			window.removeEventListener('auth:unauthorized', signOut)
			window.removeEventListener('auth:logout', signOut)
			window.removeEventListener('storage', handleStorage)
			window.removeEventListener('focus', checkSession)
			window.removeEventListener('pageshow', checkSession)
		}
	}, [pathname, router, retry])

	if (!user) {
		return (
			<main id="main" className="page-container session-state" aria-live="polite">
				<h1>Your workspace</h1>
				<p>{error || 'Checking your session…'}</p>
				{error && (
					<button className="button" onClick={() => setRetry(retry + 1)}>
						Try again
					</button>
				)}
			</main>
		)
	}

	return (
		<AuthContext.Provider value={user}>
			<div key={user.id}>{children}</div>
		</AuthContext.Provider>
	)
}
