import ProfileSettings from '@/components/profile-settings'

export default function ProfilePage() {
	return (
		<main className="page-container">
			<div className="page-heading">
				<div>
					<h1>Your profile</h1>
					<p>Manage your personal details, shipping address, and password.</p>
				</div>
			</div>
			<ProfileSettings />
		</main>
	)
}
