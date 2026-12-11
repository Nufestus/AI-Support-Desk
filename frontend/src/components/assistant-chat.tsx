'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fetchWithAuth } from '@/lib/api'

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
	const transcriptRef = useRef<HTMLDivElement>(null)
	const historyToggleRef = useRef<HTMLButtonElement>(null)
	const historyRef = useRef<HTMLElement>(null)

	useEffect(() => {
		const controller = new AbortController()
		async function loadConversations() {
			try {
				const conversations = await fetchWithAuth<Conversation[]>('/ai-chat/get-conversations', {
					signal: controller.signal,
				})
				setConversations(conversations)
				if (conversations.length > 0)
					setConversation(
						await fetchWithAuth<Conversation>(`/ai-chat/get-conversation/${conversations[0].id}`, {
							signal: controller.signal,
						}),
					)
			} catch (error) {
				if (!controller.signal.aborted)
					setError(error instanceof Error ? error.message : 'Unable to load conversations.')
			} finally {
				if (!controller.signal.aborted) setLoading(false)
			}
		}
		void loadConversations()
		return () => controller.abort()
	}, [])

	useEffect(() => {
		const transcript = transcriptRef.current
		if (transcript) transcript.scrollTop = transcript.scrollHeight
	}, [conversation?.id, conversation?.messages?.length])

	useEffect(() => {
		if (historyOpen) historyRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
	}, [historyOpen])

	function closeHistory() {
		setHistoryOpen(false)
		historyToggleRef.current?.focus()
	}

	async function newConversation() {
		setBusy(true)
		setError('')
		try {
			const conversation = await fetchWithAuth<Conversation>('/ai-chat/new-conversation', { method: 'POST' })
			setConversations((current) => [conversation, ...current])
			setConversation({ ...conversation, messages: [] })
			setDraft('')
			closeHistory()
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
			setConversation(await fetchWithAuth<Conversation>(`/ai-chat/get-conversation/${id}`))
			setDraft('')
			closeHistory()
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

	const conversationNumber = conversation
		? conversations.length - conversations.findIndex((item) => item.id === conversation.id)
		: null
	return (
		<section
			className="chat-layout"
			aria-label="Support workspace"
			onKeyDown={(event) => {
				if (event.key === 'Escape' && historyOpen) closeHistory()
			}}
		>
			<aside
				id="conversation-history"
				ref={historyRef}
				className={historyOpen ? 'chat-history history-open' : 'chat-history'}
				aria-label="Conversation history"
			>
				<div className="history-heading">
					<h2>Conversations</h2>
					<button type="button" className="text-button history-close" onClick={closeHistory}>
						Close
					</button>
				</div>
				<button
					type="button"
					className="button button-primary new-conversation"
					disabled={busy || loading}
					onClick={newConversation}
				>
					New conversation <span aria-hidden="true">+</span>
				</button>
				<nav className="conversation-list" aria-label="Saved conversations">
					{conversations.map((item, index) => (
						<button
							type="button"
							key={item.id}
							disabled={busy}
							className={item.id === conversation?.id ? 'conversation-link active' : 'conversation-link'}
							aria-current={item.id === conversation?.id ? 'true' : undefined}
							onClick={() => selectConversation(item.id)}
						>
							Conversation {conversations.length - index}
							<span aria-hidden="true">↗</span>
						</button>
					))}
				</nav>
			</aside>
			<div className="chat-main">
				<div className="chat-heading">
					<h2>{conversation ? `Conversation ${conversationNumber}` : 'Messages'}</h2>
					<button
						type="button"
						className="button history-button"
						aria-expanded={historyOpen}
						aria-controls="conversation-history"
						ref={historyToggleRef}
						onClick={() => setHistoryOpen(!historyOpen)}
					>
						History
					</button>
				</div>
				<div
					className="chat-messages"
					ref={transcriptRef}
					role="log"
					aria-label="Conversation messages"
					aria-live="polite"
				>
					{loading && (
						<p className="chat-state" role="status">
							Loading your conversations…
						</p>
					)}
					{!loading && !conversation && !error && (
						<div className="chat-empty">
							<h3>No conversations yet</h3>
							<p>Start a conversation to save your order questions.</p>
							<button type="button" className="button" disabled={busy} onClick={newConversation}>
								New conversation <span aria-hidden="true">+</span>
							</button>
						</div>
					)}
					{conversation && !conversation.messages?.length && !loading && (
						<div className="chat-empty">
							<h3>No messages yet</h3>
							<p>Write your first message below.</p>
						</div>
					)}
					{conversation?.messages?.map((message) => (
						<div
							key={message.id}
							className={message.role === 'user' ? 'message user-message' : 'message assistant-message'}
						>
							<div className="message-meta">
								<strong>{message.role === 'user' ? 'You' : 'Relay'}</strong>
								<time dateTime={message.timestamp}>
									{new Date(message.timestamp).toLocaleString('en-US', {
										month: 'short',
										day: 'numeric',
										hour: 'numeric',
										minute: '2-digit',
									})}
								</time>
							</div>
							<p className="message-bubble">{message.content}</p>
						</div>
					))}
				</div>
				{error && (
					<p className="chat-error form-error" role="alert">
						{error}
					</p>
				)}
				<form className="chat-composer" onSubmit={sendMessage} aria-busy={busy}>
					<div className="composer-row">
						<label className="sr-only" htmlFor="message">
							Message
						</label>
						<input
							id="message"
							placeholder="Write an order question…"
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
							Send <span aria-hidden="true">↑</span>
						</button>
					</div>
					<p>Messages are saved to this conversation.</p>
				</form>
			</div>
		</section>
	)
}
