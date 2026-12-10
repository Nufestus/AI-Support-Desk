'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { fetchWithAuth } from '@/lib/api'
import Icon from './icon'

type Message = { id: string; role: string; content: string; timestamp: string }
type Conversation = { id: string; messages?: Message[] }

export default function AssistantChat() {
	const [conversations, setConversations] = useState<Conversation[]>([])
	const [conversation, setConversation] = useState<Conversation | null>(null)
	const [historyOpen, setHistoryOpen] = useState(false)
	const [draft, setDraft] = useState('')
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const [loading, setLoading] = useState(true)

	useEffect(() => {
		const controller = new AbortController()

		async function loadConversations() {
			try {
				const conversations = await fetchWithAuth<Conversation[]>('/ai-chat/get-conversations', {
					signal: controller.signal,
				})
				setConversations(conversations)

				if (conversations.length > 0) {
					const conversation = await fetchWithAuth<Conversation>(
						`/ai-chat/get-conversation/${conversations[0].id}`,
						{ signal: controller.signal },
					)
					setConversation(conversation)
				}
			} catch (error) {
				if (controller.signal.aborted) return
				setError(error instanceof Error ? error.message : 'Unable to load conversations.')
			} finally {
				if (!controller.signal.aborted) setLoading(false)
			}
		}

		void loadConversations()

		return () => controller.abort()
	}, [])

	async function newConversation() {
		setBusy(true)
		setError('')

		try {
			const conversation = await fetchWithAuth<Conversation>('/ai-chat/new-conversation', { method: 'POST' })
			setConversations([conversation, ...conversations])
			setConversation({ ...conversation, messages: [] })
			setHistoryOpen(false)
		} catch (error) {
			setError(error instanceof Error ? error.message : 'Unable to create a conversation.')
		} finally {
			setBusy(false)
		}
	}

	async function selectConversation(id: string) {
		setBusy(true)
		setError('')

		try {
			const conversation = await fetchWithAuth<Conversation>(`/ai-chat/get-conversation/${id}`)
			setConversation(conversation)
			setHistoryOpen(false)
		} catch (error) {
			setError(error instanceof Error ? error.message : 'Unable to load this conversation.')
		} finally {
			setBusy(false)
		}
	}

	async function sendMessage(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()

		const content = draft.trim()
		if (!content || !conversation || busy) return

		setBusy(true)
		setError('')

		try {
			const message = await fetchWithAuth<Message>(`/ai-chat/conversation/${conversation.id}/messages`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ role: 'user', content }),
			})

			setConversation({ ...conversation, messages: [...(conversation.messages || []), message] })
			setDraft('')
		} catch (error) {
			setError(error instanceof Error ? error.message : 'Unable to send your message.')
		} finally {
			setBusy(false)
		}
	}

	return (
		<section className="card chat-layout">
			<aside
				className={historyOpen ? 'chat-history history-open' : 'chat-history'}
				aria-label="Conversation history"
			>
				<button className="button button-primary new-conversation" disabled={busy} onClick={newConversation}>
					+ &nbsp;New conversation
				</button>
				<p className="history-label">Your conversations</p>
				{conversations.map((item, index) => (
					<button
						key={item.id}
						disabled={busy}
						className={item.id === conversation?.id ? 'conversation-link active' : 'conversation-link'}
						onClick={() => selectConversation(item.id)}
					>
						<Icon name="chat" size={15} />
						Conversation {conversations.length - index}
					</button>
				))}
			</aside>

			<div className="chat-main">
				<div className="chat-heading">
					<span className="icon-tile">
						<Icon name="chat" />
					</span>
					<div>
						<h2>AI Assistant</h2>
						<p>Order support</p>
					</div>
					<button
						className="button history-button"
						aria-expanded={historyOpen}
						onClick={() => setHistoryOpen(!historyOpen)}
					>
						History
					</button>
				</div>

				<div className="chat-messages" aria-live="polite">
					{loading && <p className="empty-state">Loading your conversations…</p>}
					{error && (
						<p className="empty-state" role="alert">
							{error}
						</p>
					)}
					{!loading && !error && !conversation && (
						<div className="empty-state">
							<p>You do not have any conversations yet.</p>
							<button className="button" disabled={busy} onClick={newConversation}>
								New conversation
							</button>
						</div>
					)}
					{conversation?.messages?.map((message) => (
						<div
							key={message.id}
							className={message.role === 'user' ? 'user-message' : 'assistant-message'}
						>
							<div>
								<div className="message-meta">
									<strong>{message.role === 'user' ? 'You' : 'Relay Assistant'}</strong>
									<span>{new Date(message.timestamp).toLocaleString()}</span>
								</div>
								<p className="message-bubble">{message.content}</p>
							</div>
						</div>
					))}
				</div>

				<form className="chat-composer" onSubmit={sendMessage}>
					<div className="composer-row">
						<input
							aria-label="Message"
							placeholder="Ask about an order…"
							disabled={!conversation || busy}
							maxLength={1000}
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
						/>
						<button
							className="button button-primary"
							type="submit"
							disabled={!conversation || busy || !draft.trim()}
						>
							Send
						</button>
					</div>
					<p>Check important details against your order information.</p>
				</form>
			</div>
		</section>
	)
}
