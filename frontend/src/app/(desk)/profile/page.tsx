import ProfileSettings from '@/components/profile-settings'

export default function ProfilePage() {
	return (
		<main id="main" className="page-container">
			<div className="page-heading">
				<div>
					<h1>Account</h1>
					<p>Your sign-in details.</p>
				</div>
			</div>
			<ProfileSettings />
		</main>
	)
}
