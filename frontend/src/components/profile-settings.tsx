'use client'

import { useContext } from 'react'
import { AuthContext } from './auth-gate'
import Icon from './icon'

export default function ProfileSettings() {
	const user = useContext(AuthContext)

	if (!user) return null

	return (
		<div className="profile-columns">
			<section className="card profile-card">
				<div className="card-heading personal-heading">
					<div>
						<h2>Personal information</h2>
						<p>Your account details.</p>
					</div>
				</div>

				<div className="profile-identity">
					<span className="account-avatar profile-avatar" aria-hidden="true">
						{user.name.slice(0, 1).toUpperCase()}
					</span>
					<div>
						<h2>{user.name}</h2>
						<p>Customer account</p>
					</div>
				</div>

				<dl className="contact-details">
					<div>
						<dt>Full name</dt>
						<dd>{user.name}</dd>
					</div>
					<div>
						<dt>Email address</dt>
						<dd>{user.email || 'Not provided'}</dd>
					</div>
					<div>
						<dt>Phone number</dt>
						<dd>Not provided</dd>
					</div>
				</dl>
			</section>

			<div className="card-stack">
				<section className="card profile-card">
					<div className="card-heading icon-heading">
						<span className="icon-tile">
							<Icon name="pin" />
						</span>
						<h2>Shipping address</h2>
					</div>
					<p className="field-label">Default address</p>
					<p>No shipping address is available.</p>
				</section>
				<section className="card profile-card">
					<div className="card-heading icon-heading">
						<span className="icon-tile">
							<Icon name="lock" />
						</span>
						<h2>Password &amp; security</h2>
					</div>
					<p>Your account uses password authentication.</p>
					<p className="preview-note">Profile editing and password changes are not available yet.</p>
				</section>
			</div>
		</div>
	)
}
