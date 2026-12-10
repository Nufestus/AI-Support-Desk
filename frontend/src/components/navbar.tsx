'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useContext, useState } from 'react'
import { AuthContext } from './auth-gate'
import { fetchWithAuth } from '@/lib/api'
import Brand from './brand'
import Icon from './icon'

export default function Navbar() {
	const pathname = usePathname()
	const user = useContext(AuthContext)
	const [signingOut, setSigningOut] = useState(false)
	const [error, setError] = useState('')

	async function logout() {
		setSigningOut(true)
		setError('')

		try {
			await fetchWithAuth('/auth/logout', { method: 'POST' })
			window.dispatchEvent(new Event('auth:logout'))

			try {
				localStorage.setItem('auth:logout', String(Date.now()))
			} catch {
				// Logout still works when browser storage is disabled.
			}

			window.location.replace('/login')
		} catch {
			setError('Unable to log out. Please try again.')
			setSigningOut(false)
		}
	}

	return (
		<header className="navbar">
			<div className="nav-inner">
				<Brand />

				<nav aria-label="Main navigation" className="main-nav">
					<Link
						href="/orders"
						className={pathname.startsWith('/orders') ? 'nav-link active' : 'nav-link'}
						aria-current={pathname.startsWith('/orders') ? 'page' : undefined}
					>
						<Icon name="orders" />
						<span>Orders</span>
					</Link>
					<Link
						href="/assistant"
						className={pathname === '/assistant' ? 'nav-link active' : 'nav-link'}
						aria-current={pathname === '/assistant' ? 'page' : undefined}
					>
						<Icon name="chat" />
						<span>AI Assistant</span>
					</Link>
				</nav>

				<details className="account-menu">
					<summary
						className={pathname === '/profile' ? 'account-trigger active' : 'account-trigger'}
						aria-label="Open account menu"
					>
						<span className="account-avatar" aria-hidden="true">
							{user?.name.slice(0, 1).toUpperCase()}
						</span>
						<span>{user?.name}</span>
						<Icon name="chevron" size={16} />
					</summary>
					<div className="account-dropdown">
						<Link
							href="/profile"
							onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
						>
							<Icon name="user" />
							Profile
						</Link>
						<button type="button" disabled={signingOut} onClick={logout}>
							<Icon name="logout" />
							{signingOut ? 'Logging out…' : 'Log out'}
						</button>
						{error && <p role="alert">{error}</p>}
					</div>
				</details>
			</div>
		</header>
	)
}
