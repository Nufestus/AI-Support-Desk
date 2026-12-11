'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { fetchWithAuth } from '@/lib/api'

export default function AuthForm({ mode = 'register' }: { mode?: 'login' | 'register' }) {
	const isRegistration = mode === 'register'
	const passwordId = `${mode}-password`
	const confirmationId = `${mode}-confirmation`
	const [showPassword, setShowPassword] = useState(false)
	const [showConfirmation, setShowConfirmation] = useState(false)
	const [formMessage, setFormMessage] = useState('')
	const [submitting, setSubmitting] = useState(false)

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const formData = new FormData(event.currentTarget)
		const password = formData.get('password')
		if (isRegistration && password !== formData.get('confirmation')) {
			setFormMessage('Your passwords do not match.')
			return
		}
		setSubmitting(true)
		setFormMessage('')
		try {
			await fetchWithAuth(isRegistration ? '/auth/register' : '/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					email: String(formData.get('email')),
					password: String(password),
					...(isRegistration ? { username: String(formData.get('name')) } : {}),
				}),
			})
			window.location.replace('/orders')
		} catch (error) {
			setFormMessage(error instanceof Error ? error.message : 'Unable to sign in. Please try again.')
			setSubmitting(false)
		}
	}

	return (
		<form
			onSubmit={handleSubmit}
			className="auth-form"
			aria-busy={submitting}
			aria-describedby={formMessage ? 'auth-message' : undefined}
		>
			<div className="auth-form-heading">
				<h1>{isRegistration ? 'Create an account' : 'Log in'}</h1>
				<p>
					{isRegistration
						? 'Use your email to set up your Relay account.'
						: 'Enter your account details to continue.'}
				</p>
			</div>
			<fieldset disabled={submitting} className="auth-fields">
				<legend className="sr-only">Account details</legend>
				{isRegistration && (
					<label className="form-field">
						<span>Full name</span>
						<input
							name="name"
							minLength={3}
							maxLength={30}
							autoComplete="name"
							placeholder="Your full name"
							required
						/>
					</label>
				)}
				<label className="form-field">
					<span>Email address</span>
					<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
				</label>
				<div className="form-field">
					<label htmlFor={passwordId}>Password</label>
					<div className="password-field">
						<input
							id={passwordId}
							minLength={8}
							maxLength={128}
							name="password"
							type={showPassword ? 'text' : 'password'}
							autoComplete={isRegistration ? 'new-password' : 'current-password'}
							placeholder={isRegistration ? 'At least 8 characters' : 'Your password'}
							required
						/>
						<button
							type="button"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
							aria-pressed={showPassword}
							onClick={() => setShowPassword(!showPassword)}
						>
							<Image src="/design/show-password.svg" width={18} height={18} alt="" />
						</button>
					</div>
				</div>
				{isRegistration && (
					<div className="form-field">
						<label htmlFor={confirmationId}>Confirm password</label>
						<div className="password-field">
							<input
								id={confirmationId}
								name="confirmation"
								type={showConfirmation ? 'text' : 'password'}
								autoComplete="new-password"
								placeholder="Repeat your password"
								required
							/>
							<button
								type="button"
								aria-label={showConfirmation ? 'Hide confirmed password' : 'Show confirmed password'}
								aria-pressed={showConfirmation}
								onClick={() => setShowConfirmation(!showConfirmation)}
							>
								<Image src="/design/show-password.svg" width={18} height={18} alt="" />
							</button>
						</div>
					</div>
				)}
			</fieldset>
			{formMessage && (
				<p role="alert" id="auth-message" className="form-error">
					{formMessage}
				</p>
			)}
			<button type="submit" disabled={submitting} className="button button-primary auth-submit">
				{submitting
					? isRegistration
						? 'Creating account…'
						: 'Logging in…'
					: isRegistration
						? 'Create account'
						: 'Log in'}
				<span aria-hidden="true">→</span>
			</button>
			<p className="auth-alternative">
				{isRegistration ? 'Already have an account?' : 'New to Relay?'}{' '}
				<Link href={isRegistration ? '/login' : '/register'}>
					{isRegistration ? 'Log in' : 'Create an account'}
				</Link>
			</p>
		</form>
	)
}
