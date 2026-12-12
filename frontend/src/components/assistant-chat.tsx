'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { fetchWithAuth } from '@/lib/api'

type Message = { id: string; role: string; content: string; timestamp: string }
type Conversation = { id: string; messages?: Message[] }
type ChatReply = { messages: Message[] }

export default function AssistantChat() {
	const [conversations, setConversations] = useState<Conversation[]>([])
	const [conversation, setConversation] = useState<Conversation | null>(null)
	const [historyOpen, setHistoryOpen] = useState(false)
	const [draft, setDraft] = useState('')
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const [sending, setSending] = useState(false)
	const [loading, setLoading] = useState(true)
	const [pendingDelete, setPendingDelete] = useState<{ id: string; number: number } | null>(null)
	const [deleteError, setDeleteError] = useState('')
	const [notice, setNotice] = useState('')
	const transcriptRef = useRef<HTMLDivElement>(null)
	const historyToggleRef = useRef<HTMLButtonElement>(null)
	const historyRef = useRef<HTMLElement>(null)
	const deleteDialogRef = useRef<HTMLDialogElement>(null)
	const cancelDeleteRef = useRef<HTMLButtonElement>(null)
	const deleteErrorRef = useRef<HTMLParagraphElement>(null)
	const dialogId = useId()

	useEffect(() => {
		if (!pendingDelete) return
		const dialog = deleteDialogRef.current
		if (dialog && !dialog.open) dialog.showModal()
		cancelDeleteRef.current?.focus()
		return () => dialog?.close()
	}, [pendingDelete])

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
	}, [conversation?.id, conversation?.messages?.length, sending])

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
		setNotice('')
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
		setNotice('')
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

	async function deleteConversation() {
		if (!pendingDelete || busy) return
		setBusy(true)
		setDeleteError('')
		setError('')
		try {
			await fetchWithAuth(`/ai-chat/conversation/${pendingDelete.id}`, { method: 'DELETE' })
			const remaining = conversations.filter((item) => item.id !== pendingDelete.id)
			setConversations(remaining)
			if (conversation?.id === pendingDelete.id) {
				setConversation(null)
				setDraft('')
				if (remaining[0]) {
					try {
						setConversation(
							await fetchWithAuth<Conversation>(`/ai-chat/get-conversation/${remaining[0].id}`),
						)
					} catch {
						setError('The conversation was deleted. Select another conversation to load its messages.')
					}
				}
			}
			setPendingDelete(null)
			setNotice('Conversation deleted.')
			requestAnimationFrame(() => {
				const active = historyRef.current?.querySelector<HTMLButtonElement>(
					'.conversation-link[aria-current="true"]',
				)
				const create = historyRef.current?.querySelector<HTMLButtonElement>('.new-conversation')
				const nextFocus = active || create
				nextFocus?.focus()
			})
		} catch (error) {
			setDeleteError(
				error instanceof Error ? error.message : 'Unable to delete this conversation. Please try again.',
			)
			requestAnimationFrame(() => deleteErrorRef.current?.focus())
		} finally {
			setBusy(false)
		}
	}

	async function sendMessage(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const content = draft.trim()
		if (!content || !conversation || busy) return
		const savedMessages = conversation.messages || []
		const pendingMessage: Message = {
			id: crypto.randomUUID(),
			role: 'user',
			content,
			timestamp: new Date().toISOString(),
		}
		setConversation({ ...conversation, messages: [...savedMessages, pendingMessage] })
		setDraft('')
		setBusy(true)
		setSending(true)
		setError('')
		try {
			const reply = await fetchWithAuth<ChatReply>(`/ai-chat/conversation/${conversation.id}/messages`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ role: 'user', content }),
			})
			// Replace the temporary message with the saved question and AI reply.
			setConversation({ ...conversation, messages: [...savedMessages, ...reply.messages] })
		} catch {
			const fallbackMessage: Message = {
				id: crypto.randomUUID(),
				role: 'assistant',
				content: "I'm having trouble responding right now. Please try again in a moment.",
				timestamp: new Date().toISOString(),
			}
			setConversation({ ...conversation, messages: [...savedMessages, pendingMessage, fallbackMessage] })
		} finally {
			setSending(false)
			setBusy(false)
		}
	}

	const conversationNumber = conversation
		? conversations.length - conversations.findIndex((item) => item.id === conversation.id)
		: null
	return (
		<>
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
							<div className="conversation-row" key={item.id}>
								<button
									type="button"
									disabled={busy}
									className={
										item.id === conversation?.id ? 'conversation-link active' : 'conversation-link'
									}
									aria-current={item.id === conversation?.id ? 'true' : undefined}
									onClick={() => selectConversation(item.id)}
								>
									Conversation {conversations.length - index}
									<span aria-hidden="true">↗</span>
								</button>
								<button
									type="button"
									className="conversation-delete"
									disabled={busy || loading}
									aria-label={`Delete conversation ${conversations.length - index}`}
									onClick={() => {
										setDeleteError('')
										setNotice('')
										setPendingDelete({ id: item.id, number: conversations.length - index })
									}}
								>
									Delete
								</button>
							</div>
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
								<h3>{conversations.length ? 'Choose a conversation' : 'No conversations yet'}</h3>
								<p>
									{conversations.length
										? 'Open a saved conversation from history, or start a new one.'
										: 'Start a conversation to save your order questions.'}
								</p>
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
								className={
									message.role === 'user' ? 'message user-message' : 'message assistant-message'
								}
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
						{sending && <p className="chat-state" role="status">Relay is replying…</p>}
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
								placeholder="Ask about an order or policy…"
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
								{sending ? 'Sending…' : 'Send'} <span aria-hidden="true">↑</span>
							</button>
						</div>
						<p>Replies use company policies and relevant order information.</p>
					</form>
				</div>
			</section>
			<p className="sr-only" role="status">
				{notice}
			</p>
			<dialog
				ref={deleteDialogRef}
				className="confirm-dialog"
				aria-labelledby={`${dialogId}-title`}
				aria-describedby={`${dialogId}-description`}
				aria-busy={busy}
				onKeyDown={(event) => {
					if (event.key !== 'Tab') return
					const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
					const first = buttons[0]
					const last = buttons[buttons.length - 1]
					if (!first) {
						event.preventDefault()
						return
					}
					const active = document.activeElement
					if (
						(event.shiftKey && active === first) ||
						(!event.shiftKey && active === last) ||
						!Array.from(buttons).some((button) => button === active)
					) {
						event.preventDefault()
						;(event.shiftKey ? last : first).focus()
					}
				}}
				onCancel={(event) => {
					event.preventDefault()
					if (!busy) setPendingDelete(null)
				}}
			>
				<h2 id={`${dialogId}-title`}>Delete conversation {pendingDelete?.number}?</h2>
				<p id={`${dialogId}-description`}>
					This conversation and all its messages will be permanently deleted.
				</p>
				{deleteError && (
					<p className="form-error" role="alert" tabIndex={-1} ref={deleteErrorRef}>
						{deleteError}
					</p>
				)}
				<div className="confirm-actions">
					<button
						type="button"
						className="button"
						ref={cancelDeleteRef}
						disabled={busy}
						onClick={() => setPendingDelete(null)}
					>
						Cancel
					</button>
					<button type="button" className="button button-danger" disabled={busy} onClick={deleteConversation}>
						{busy ? 'Deleting…' : 'Delete conversation'}
					</button>
				</div>
			</dialog>
		</>
	)
}
