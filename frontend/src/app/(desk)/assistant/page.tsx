import AssistantChat from '@/components/assistant-chat'

export default function AssistantPage() {
	return (
		<main className="page-container assistant-page">
			<div className="page-heading">
				<div>
					<h1>AI Assistant</h1>
					<p>Get help with deliveries, tracking, and order questions.</p>
				</div>
			</div>
			<AssistantChat />
		</main>
	)
}
