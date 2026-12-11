export default function StatusBadge({ status }: { status: string }) {
	const tone = ['shipped', 'delivered', 'processing', 'pending', 'cancelled'].includes(status.toLowerCase())
		? status.toLowerCase()
		: 'unknown'
	return (
		<span className={`status-badge ${tone}`}>
			<span className="status-dot" aria-hidden="true" />
			{status}
		</span>
	)
}
