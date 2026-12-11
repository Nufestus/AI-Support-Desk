import AssistantChat from '@/components/assistant-chat'

export default function AssistantPage() {
	return (
		<main id="main" className="page-container assistant-page">
			<div className="page-heading">
				<div>
					<h1>Support</h1>
					<p>Your saved conversations.</p>
				</div>
			</div>
			<AssistantChat />
		</main>
	)
}
