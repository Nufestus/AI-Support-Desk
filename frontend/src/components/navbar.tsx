'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useContext, useEffect, useRef, useState } from 'react'
import { AuthContext } from './auth-gate'
import { fetchWithAuth } from '@/lib/api'
import Brand from './brand'
import Icon from './icon'

export default function Navbar() {
	const pathname = usePathname()
	const user = useContext(AuthContext)
	const menuRef = useRef<HTMLDetailsElement>(null)
	const [signingOut, setSigningOut] = useState(false)
	const [error, setError] = useState('')

	useEffect(() => {
		function closeOutside(event: PointerEvent) {
			if (event.target instanceof Node && !menuRef.current?.contains(event.target) && menuRef.current)
				menuRef.current.open = false
		}
		document.addEventListener('pointerdown', closeOutside)
		return () => document.removeEventListener('pointerdown', closeOutside)
	}, [])

	async function logout() {
		setSigningOut(true)
		setError('')
		try {
			await fetchWithAuth('/auth/logout', { method: 'POST' })
			window.dispatchEvent(new Event('auth:logout'))
			try {
				localStorage.setItem('auth:logout', String(Date.now()))
			} catch {
				/* Session logout also works without browser storage. */
			}
			window.location.replace('/login')
		} catch {
			setError('Unable to log out. Please try again.')
			setSigningOut(false)
		}
	}

	return (
		<header className="navbar">
			<div className="nav-inner workspace-width">
				<Brand />
				<nav aria-label="Main navigation" className="main-nav">
					<Link
						href="/orders"
						className={pathname.startsWith('/orders') ? 'nav-link active' : 'nav-link'}
						aria-current={pathname.startsWith('/orders') ? 'page' : undefined}
					>
						Orders
					</Link>
					<Link
						href="/assistant"
						className={pathname === '/assistant' ? 'nav-link active' : 'nav-link'}
						aria-current={pathname === '/assistant' ? 'page' : undefined}
					>
						Support
					</Link>
				</nav>
				<details
					className="account-menu"
					ref={menuRef}
					onKeyDown={(event) => {
						if (event.key === 'Escape' && menuRef.current?.open) {
							menuRef.current.open = false
							menuRef.current.querySelector('summary')?.focus()
						}
					}}
				>
					<summary className={pathname === '/profile' ? 'account-trigger active' : 'account-trigger'}>
						<span className="account-avatar" aria-hidden="true">
							{user?.name.slice(0, 1).toUpperCase()}
						</span>
						<span className="account-name">{user?.name}</span>
						<span className="sr-only">Account menu</span>
						<Icon name="chevron" size={16} />
					</summary>
					<div className="account-dropdown">
						<p className="account-menu-name">{user?.name}</p>
						<Link
							href="/profile"
							onClick={() => {
								if (menuRef.current) menuRef.current.open = false
							}}
						>
							Account details <span aria-hidden="true">↗</span>
						</Link>
						<button type="button" disabled={signingOut} onClick={logout}>
							{signingOut ? 'Logging out…' : 'Log out'}
						</button>
						{error && (
							<p className="form-error" role="alert">
								{error}
							</p>
						)}
					</div>
				</details>
			</div>
		</header>
	)
}
