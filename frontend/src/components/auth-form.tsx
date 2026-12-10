'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { fetchWithAuth } from '@/lib/api'

export default function AuthForm({ mode = 'register' }: { mode?: 'login' | 'register' }) {
	const isRegistration = mode === 'register'
	const [showPassword, setShowPassword] = useState(false)
	const [showConfirmation, setShowConfirmation] = useState(false)
	const [formMessage, setFormMessage] = useState('')
	const [submitting, setSubmitting] = useState(false)

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()

		const formData = new FormData(event.currentTarget)
		const password = formData.get('password')
		const confirmation = formData.get('confirmation')

		if (isRegistration && password !== confirmation) {
			setFormMessage('Your passwords do not match.')
			return
		}

		setSubmitting(true)
		setFormMessage('')

		const credentials = {
			email: String(formData.get('email')),
			password: String(password),
			...(isRegistration ? { username: String(formData.get('name')) } : {}),
		}

		try {
			await fetchWithAuth(isRegistration ? '/auth/register' : '/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(credentials),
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
			className="registration-form flex w-full max-w-[406px] flex-col gap-5 rounded-xl border border-[#e2e8f0] bg-white px-[26px] py-[25px]"
		>
			<div>
				<h1 className="text-[25px] leading-[31px] font-bold">
					{isRegistration ? 'Create an account' : 'Log in to Relay'}
				</h1>
				<p className="mt-1 text-[13px] leading-[19px] text-[#64748b]">
					{isRegistration
						? 'Track your orders and get support in one place.'
						: 'Access your orders and the AI Assistant.'}
				</p>
			</div>

			<div className="flex flex-col gap-[13px]">
				{isRegistration && (
					<label className="registration-field">
						<span>Full name</span>
						<input
							name="name"
							minLength={3}
							maxLength={30}
							autoComplete="name"
							placeholder="Enter your full name"
							required
						/>
					</label>
				)}

				<label className="registration-field">
					<span>Email address</span>
					<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
				</label>

				<div className="registration-field">
					<label htmlFor="password">Password</label>

					<div className="relative">
						<input
							id="password"
							minLength={8}
							maxLength={128}
							name="password"
							type={showPassword ? 'text' : 'password'}
							autoComplete={isRegistration ? 'new-password' : 'current-password'}
							placeholder={isRegistration ? 'Create a password' : 'Enter your password'}
							required
						/>

						<button
							type="button"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
							aria-pressed={showPassword}
							onClick={() => setShowPassword(!showPassword)}
							className="absolute inset-y-0 right-0 flex w-[41px] items-center justify-center"
						>
							<Image src="/design/show-password.svg" width={17} height={17} alt="" />
						</button>
					</div>
				</div>

				{isRegistration && (
					<div className="registration-field">
						<label htmlFor="confirmation">Confirm password</label>

						<div className="relative">
							<input
								id="confirmation"
								name="confirmation"
								type={showConfirmation ? 'text' : 'password'}
								autoComplete="new-password"
								placeholder="Re-enter your password"
								required
							/>

							<button
								type="button"
								aria-label={showConfirmation ? 'Hide confirmed password' : 'Show confirmed password'}
								aria-pressed={showConfirmation}
								onClick={() => setShowConfirmation(!showConfirmation)}
								className="absolute inset-y-0 right-0 flex w-[41px] items-center justify-center"
							>
								<Image src="/design/show-password.svg" width={17} height={17} alt="" />
							</button>
						</div>
					</div>
				)}
			</div>

			<button
				type="submit"
				disabled={submitting}
				className="rounded-lg bg-[#3b82f6] px-[13px] py-[9px] text-[13px] leading-[19px] font-semibold text-[#071c3d] hover:bg-[#3076ea]"
			>
				{isRegistration ? 'Create account' : 'Log in'}
			</button>

			<p className="flex justify-center gap-[5px] text-[13px] leading-[19px] text-[#64748b]">
				{isRegistration ? 'Already have an account?' : 'New to Relay?'}
				<Link
					href={isRegistration ? '/login' : '/register'}
					className="font-semibold text-[#1859b8] hover:underline"
				>
					{isRegistration ? 'Log in' : 'Create an account'}
				</Link>
			</p>

			{formMessage && (
				<p role="status" className="text-[13px] leading-[19px] text-[#64748b]">
					{formMessage}
				</p>
			)}
		</form>
	)
}
