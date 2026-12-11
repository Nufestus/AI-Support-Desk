'use client'

import { useContext } from 'react'
import { AuthContext } from './auth-gate'

export default function ProfileSettings() {
	const user = useContext(AuthContext)
	if (!user) return null
	return (
		<div className="profile-layout">
			<div className="profile-identity">
				<span className="profile-avatar" aria-hidden="true">
					{user.name.slice(0, 1).toUpperCase()}
				</span>
				<p>{user.name}</p>
				<span>Customer account</span>
			</div>
			<div>
				<section className="profile-section">
					<h2>Account details</h2>
					<dl className="account-details">
						<div>
							<dt>Full name</dt>
							<dd>{user.name}</dd>
						</div>
						<div>
							<dt>Email address</dt>
							<dd>{user.email || 'Not provided'}</dd>
						</div>
						<div>
							<dt>Sign-in method</dt>
							<dd>Password</dd>
						</div>
					</dl>
				</section>
				<section className="profile-section">
					<h2>Account changes</h2>
					<p>Profile editing and password changes are not available yet.</p>
				</section>
			</div>
		</div>
	)
}
