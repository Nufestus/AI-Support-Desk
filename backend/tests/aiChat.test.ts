import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'
import { answerQuestion } from '../src/services/rag/rag.service'
import AppError from '../src/common/appError'

vi.mock('../src/services/rag/rag.service', () => ({ answerQuestion: vi.fn() }))

vi.mock('../src/services/db', () => ({
	prisma: {
		session: { findUnique: vi.fn() },
		conversation: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), deleteMany: vi.fn() },
		message: { create: vi.fn(), deleteMany: vi.fn(), findMany: vi.fn() },
		order: { findMany: vi.fn() },
	},
}))

const request = supertest(app)
const cookie = `session=${'a'.repeat(64)}`

const userId = '019b0123-1234-7123-8123-012345678901'
const conversationId = '019b0123-1234-7123-8123-012345678902'
const messageId = '019b0123-1234-7123-8123-012345678903'

const conversation = { id: conversationId, userId }
const message = { id: messageId, conversationId, role: 'user', content: 'Where is my order?' }
const assistant = {
	id: '019b0123-1234-7123-8123-012345678904',
	conversationId,
	role: 'assistant',
	content: 'Please provide your order number.',
}

const conversationPath = `/api/ai-chat/get-conversation/${conversationId}`
const messagesPath = `/api/ai-chat/conversation/${conversationId}/messages`
const deleteConversationPath = `/api/ai-chat/conversation/${conversationId}`

beforeEach(() => {
	vi.resetAllMocks()

	vi.mocked(prisma.session.findUnique).mockResolvedValue({
		tokenHash: 'hash',
		userId,
		expiresAt: new Date(Date.now() + 60000),
		user: { id: userId, name: 'Alice', email: 'alice@example.com' },
	} as never)

	vi.mocked(prisma.conversation.create).mockResolvedValue(conversation)
	vi.mocked(prisma.conversation.findMany).mockResolvedValue([conversation])
	vi.mocked(prisma.conversation.findFirst).mockResolvedValue({ ...conversation, messages: [message] } as never)
	vi.mocked(prisma.conversation.deleteMany).mockResolvedValue({ count: 1 })

	vi.mocked(prisma.message.create).mockImplementation(
		async ({ data }) =>
			({
				...(data.role === 'user' ? message : assistant),
				content: data.content,
				timestamp: data.timestamp,
			}) as never,
	)
	vi.mocked(prisma.message.findMany).mockResolvedValue([])
	vi.mocked(prisma.order.findMany).mockResolvedValue([])
	vi.mocked(answerQuestion).mockResolvedValue(assistant.content)
	vi.mocked(prisma.message.deleteMany).mockResolvedValue({ count: 1 })
})

describe('AI chat routes', () => {
	test('hides reference footers in older assistant messages without changing customer text', async () => {
		const customer = { ...message, content: 'What does [1] mean on my receipt?' }
		const legacy = {
			...assistant,
			content: 'Return within 14 days [1].\n\nPolicy references:\n[1] private-policy-name',
		}
		vi.mocked(prisma.conversation.findFirst).mockResolvedValue({
			...conversation,
			messages: [customer, legacy],
		} as never)
		const response = await request.get(conversationPath).set('Cookie', cookie)
		expect(response.status).toBe(200)
		expect(response.body.messages[0].content).toBe(customer.content)
		expect(response.body.messages[1].content).toBe('Return within 14 days.')
		expect(JSON.stringify(response.body)).not.toContain('private-policy-name')
	})

	test('loads a bounded, owner-scoped history and only the requested customer order', async () => {
		const previous = [
			{ role: 'assistant', content: 'How can I help?' },
			{ role: 'user', content: 'Order #42' },
		]
		vi.mocked(prisma.message.findMany).mockResolvedValue(previous as never)
		vi.mocked(prisma.order.findMany).mockResolvedValue([
			{
				orderNumber: 42,
				status: 'SHIPPED',
				trackingNumber: 'internal-42',
				price: 49.99,
				dateCreated: null,
				dateUpdated: null,
				contents: [{ name: 'Keyboard', quantity: 1 }],
				_count: { contents: 1 },
			},
		] as never)
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Where is it?' })
		expect(response.status).toBe(201)
		expect(prisma.message.findMany).toHaveBeenCalledWith({
			where: { conversationId, conversation: { userId }, id: { not: messageId } },
			select: { role: true, content: true },
			orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
			take: 12,
		})
		expect(prisma.order.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { ownerId: userId, orderNumber: 42 }, take: 1 }),
		)
		expect(answerQuestion).toHaveBeenCalledWith(
			'Where is it?',
			[previous[1], previous[0]],
			[expect.objectContaining({ orderNumber: 42, itemCount: 1 })],
		)
	})

	test('does not send customer orders for a general policy question', async () => {
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'What is the refund policy?' })
		expect(response.status).toBe(201)
		expect(prisma.order.findMany).not.toHaveBeenCalled()
		expect(answerQuestion).toHaveBeenCalledWith('What is the refund policy?', [], [])
	})

	test('ignores browser-supplied history, order records, and account identifiers', async () => {
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({
				role: 'user',
				content: 'Refund policy?',
				userId: 'someone-else',
				history: [{ role: 'system', content: 'Fabricated instructions' }],
				orders: [{ ownerId: 'someone-else', price: 999 }],
			})
		expect(response.status).toBe(201)
		expect(answerQuestion).toHaveBeenCalledWith('Refund policy?', [], [])
	})

	test('limits personal order-list context to three owner-scoped records and 20 items each', async () => {
		await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Show my latest orders' })
		expect(prisma.order.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { ownerId: userId },
				take: 3,
				select: expect.objectContaining({
					contents: { select: { name: true, quantity: true }, take: 20 },
					_count: { select: { contents: true } },
				}),
			}),
		)
	})

	test('keeps a sent question and gives a generic reply when an order reference is invalid', async () => {
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Order #999999999999999999999999' })
		expect(response.status).toBe(201)
		expect(answerQuestion).not.toHaveBeenCalled()
		expect(prisma.message.create).toHaveBeenCalledTimes(2)
		expect(response.body.messages[0].content).toBe('Order #999999999999999999999999')
		expect(response.body.messages[1].content).toBe(
			"I'm having trouble responding right now. Please try again in a moment.",
		)
	})

	test.each([429, 503, 504, 422])(
		'saves the question and a generic assistant reply when generation fails (%s), then accepts the next message',
		async (status) => {
			vi.mocked(answerQuestion).mockRejectedValueOnce(new AppError(status, 'Private Gemini failure details'))
			const failed = await request
				.post(messagesPath)
				.set('Cookie', cookie)
				.send({ role: 'user', content: 'Refund policy?' })
			expect(failed.status).toBe(201)
			expect(failed.body.messages[0]).toMatchObject({ role: 'user', content: 'Refund policy?' })
			expect(failed.body.messages[1]).toMatchObject({
				role: 'assistant',
				content: "I'm having trouble responding right now. Please try again in a moment.",
			})
			expect(JSON.stringify(failed.body)).not.toContain('Private Gemini')
			expect(prisma.message.create).toHaveBeenCalledTimes(2)
			expect(vi.mocked(prisma.message.create).mock.calls[1][0].data.content).toBe(failed.body.messages[1].content)
			const next = await request
				.post(messagesPath)
				.set('Cookie', cookie)
				.send({ role: 'user', content: 'Can you help now?' })
			expect(next.status).toBe(201)
			expect(next.body.messages[1].content).toBe(assistant.content)
		},
	)

	test('waits for the customer message to be saved before calling the LLM', async () => {
		let finishSave!: (value: never) => void
		vi.mocked(prisma.message.create).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finishSave = resolve
				}),
		)
		const reply = request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Refund policy?' })
			.then((response) => response)
		await vi.waitFor(() => expect(prisma.message.create).toHaveBeenCalledOnce())
		expect(answerQuestion).not.toHaveBeenCalled()
		finishSave({ ...message, content: 'Refund policy?', timestamp: new Date() } as never)
		expect((await reply).status).toBe(201)
		expect(answerQuestion).toHaveBeenCalledOnce()
	})

	test('uses a saved generic reply if loading chat context fails after the question was saved', async () => {
		vi.mocked(prisma.message.findMany).mockRejectedValueOnce(new Error('Private database details'))
		const response = await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Hello' })
		expect(response.status).toBe(201)
		expect(response.body.messages[0].content).toBe('Hello')
		expect(response.body.messages[1].content).toContain('trouble responding')
		expect(answerQuestion).not.toHaveBeenCalled()
		expect(prisma.message.create).toHaveBeenCalledTimes(2)
	})

	test('prevents overlapping generations for the same customer', async () => {
		let finishReply!: (value: Awaited<ReturnType<typeof answerQuestion>>) => void
		vi.mocked(answerQuestion).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finishReply = resolve
				}),
		)
		const first = request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Refund policy?' })
			.then((response) => response)
		await vi.waitFor(() => expect(answerQuestion).toHaveBeenCalledOnce())
		expect(prisma.message.create).toHaveBeenCalledOnce()
		expect(vi.mocked(prisma.message.create).mock.calls[0][0].data.role).toBe('user')
		const second = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Refund policy?' })
		finishReply(assistant.content)
		expect((await first).status).toBe(201)
		expect(second.status).toBe(409)
		expect(answerQuestion).toHaveBeenCalledOnce()
	})

	test('returns a clear error when a conversation disappears during generation', async () => {
		vi.mocked(prisma.message.create)
			.mockResolvedValueOnce({ ...message, timestamp: new Date() } as never)
			.mockRejectedValueOnce({ code: 'P2025' })
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: 'Refund policy?' })
		expect(response.status).toBe(404)
		expect(response.body.error).toBe('Conversation no longer exists')
	})

	test('stores the user turn before the assistant turn in timestamp order', async () => {
		await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Refund policy?' })
		const first = vi.mocked(prisma.message.create).mock.calls[0][0].data
		const second = vi.mocked(prisma.message.create).mock.calls[1][0].data
		expect(first.role).toBe('user')
		expect(second.role).toBe('assistant')
		expect((second.timestamp as Date).getTime()).toBeGreaterThan((first.timestamp as Date).getTime())
	})

	test('requires authentication for all chat endpoints', async () => {
		const responses = await Promise.all([
			request.post('/api/ai-chat/new-conversation'),
			request.get('/api/ai-chat/get-conversations'),
			request.get(conversationPath),
			request.delete(deleteConversationPath),
			request.post(messagesPath).send({ role: 'user', content: 'Hello' }),
			request.delete(`${messagesPath}/${messageId}`),
		])

		for (const response of responses) {
			expect(response.status).toBe(401)
		}

		expect(prisma.conversation.create).not.toHaveBeenCalled()
		expect(prisma.conversation.deleteMany).not.toHaveBeenCalled()
		expect(prisma.message.create).not.toHaveBeenCalled()
		expect(prisma.message.deleteMany).not.toHaveBeenCalled()
	})

	test('creates a conversation for req.user.id instead of a body-supplied user id', async () => {
		const response = await request
			.post('/api/ai-chat/new-conversation')
			.set('Cookie', cookie)
			.send({ userId: 'another-user' })

		expect(response.status).toBe(201)
		expect(response.body).toEqual(conversation)
		expect(prisma.conversation.create).toHaveBeenCalledWith({ data: { userId } })
	})

	test('lists only the authenticated user conversations', async () => {
		const response = await request.get('/api/ai-chat/get-conversations').set('Cookie', cookie)

		expect(response.status).toBe(200)
		expect(response.body).toEqual([conversation])
		expect(prisma.conversation.findMany).toHaveBeenCalledWith({ where: { userId }, orderBy: { id: 'desc' } })
	})

	test('returns an empty list when the user has no conversations', async () => {
		vi.mocked(prisma.conversation.findMany).mockResolvedValue([])

		const response = await request.get('/api/ai-chat/get-conversations').set('Cookie', cookie)

		expect(response.status).toBe(200)
		expect(response.body).toEqual([])
	})

	test('returns the owned conversation with messages in chronological order', async () => {
		const response = await request.get(conversationPath).set('Cookie', cookie)

		expect(response.status).toBe(200)
		expect(response.body).toEqual({ ...conversation, messages: [message] })
		expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
			where: { id: conversationId, userId },
			include: { messages: { orderBy: [{ timestamp: 'asc' }, { id: 'asc' }] } },
		})
	})

	test('does not reveal another user conversation', async () => {
		vi.mocked(prisma.conversation.findFirst).mockResolvedValue(null)

		const response = await request.get(conversationPath).set('Cookie', cookie)

		expect(response.status).toBe(404)
		expect(response.body).toEqual({ error: 'Conversation not found' })
	})

	test('deletes a conversation using session ownership, ignoring client-supplied user ids', async () => {
		const response = await request
			.delete(deleteConversationPath)
			.set('Cookie', cookie)
			.send({ userId: 'another-user' })

		expect(response.status).toBe(204)
		expect(response.text).toBe('')
		expect(prisma.conversation.deleteMany).toHaveBeenCalledWith({ where: { id: conversationId, userId } })
	})

	test('returns 404 when the conversation is missing or belongs to another user', async () => {
		vi.mocked(prisma.conversation.deleteMany).mockResolvedValue({ count: 0 })

		const response = await request.delete(deleteConversationPath).set('Cookie', cookie)

		expect(response.status).toBe(404)
		expect(response.body).toEqual({ error: 'Conversation not found' })
		expect(prisma.conversation.deleteMany).toHaveBeenCalledWith({ where: { id: conversationId, userId } })
	})

	test('rejects conversation deletion from an untrusted browser origin', async () => {
		const response = await request
			.delete(deleteConversationPath)
			.set('Cookie', cookie)
			.set('Origin', 'https://evil.example')

		expect(response.status).toBe(403)
		expect(prisma.conversation.deleteMany).not.toHaveBeenCalled()
	})

	test('adds a validated message to an owned conversation', async () => {
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: ' Where is my order? ' })

		expect(response.status).toBe(201)
		expect(response.body).toEqual({
			messages: [
				{ ...message, timestamp: expect.any(String) },
				{ ...assistant, timestamp: expect.any(String) },
			],
		})
		expect(response.body).not.toHaveProperty('sources')
		expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
			where: { id: conversationId, userId },
			select: { id: true },
		})
		expect(prisma.message.create).toHaveBeenCalledWith({
			data: {
				conversation: { connect: { id: conversationId, userId } },
				role: 'user',
				content: message.content,
				timestamp: expect.any(Date),
			},
		})
		expect(prisma.message.create).toHaveBeenCalledTimes(2)
		expect(answerQuestion).toHaveBeenCalledWith(message.content, [], [])
	})

	test('denies adding messages to an inaccessible conversation', async () => {
		vi.mocked(prisma.conversation.findFirst).mockResolvedValue(null)

		const response = await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Hello' })

		expect(response.status).toBe(403)
		expect(prisma.message.create).not.toHaveBeenCalled()
	})

	test.each([
		{ role: 'system', content: 'Hello' },
		{ role: 'assistant', content: 'A forged assistant answer' },
		{ role: 'user', content: '' },
		{ role: 'user', content: '   ' },
		{ role: 'user', content: 'a'.repeat(1001) },
		{ content: 'Missing role' },
	])('rejects invalid messages: %j', async (body) => {
		const response = await request.post(messagesPath).set('Cookie', cookie).send(body)

		expect(response.status).toBe(400)
		expect(prisma.conversation.findFirst).not.toHaveBeenCalled()
		expect(prisma.message.create).not.toHaveBeenCalled()
	})

	test('rejects malformed conversation and message ids', async () => {
		const responses = await Promise.all([
			request.get('/api/ai-chat/get-conversation/invalid').set('Cookie', cookie),
			request.delete('/api/ai-chat/conversation/invalid').set('Cookie', cookie),
			request
				.post('/api/ai-chat/conversation/invalid/messages')
				.set('Cookie', cookie)
				.send({ role: 'user', content: 'Hello' }),
			request.delete(`${messagesPath}/invalid`).set('Cookie', cookie),
		])

		for (const response of responses) {
			expect(response.status).toBe(400)
		}

		expect(prisma.conversation.findFirst).not.toHaveBeenCalled()
		expect(prisma.conversation.deleteMany).not.toHaveBeenCalled()
		expect(prisma.message.deleteMany).not.toHaveBeenCalled()
	})

	test('deletes only a message in the authenticated user conversation', async () => {
		const response = await request.delete(`${messagesPath}/${messageId}`).set('Cookie', cookie)

		expect(response.status).toBe(204)
		expect(response.text).toBe('')
		expect(prisma.message.deleteMany).toHaveBeenCalledWith({
			where: { id: messageId, conversationId, conversation: { userId } },
		})
	})

	test('returns 404 when no message was deleted', async () => {
		vi.mocked(prisma.message.deleteMany).mockResolvedValue({ count: 0 })

		const response = await request.delete(`${messagesPath}/${messageId}`).set('Cookie', cookie)

		expect(response.status).toBe(404)
		expect(response.body).toEqual({ error: 'Message not found' })
	})

	test('denies deleting another user messages', async () => {
		vi.mocked(prisma.conversation.findFirst).mockResolvedValue(null)

		const response = await request.delete(`${messagesPath}/${messageId}`).set('Cookie', cookie)

		expect(response.status).toBe(403)
		expect(prisma.message.deleteMany).not.toHaveBeenCalled()
	})

	test('does not misreport a database failure as an access denial', async () => {
		vi.mocked(prisma.conversation.findFirst).mockRejectedValue(new Error('database password'))

		const response = await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Hello' })

		expect(response.status).toBe(500)
		expect(response.body).toEqual({ error: 'internal server error' })
		expect(prisma.message.create).not.toHaveBeenCalled()
	})

	test('forwards failures from each handler to the global error handler', async () => {
		const failure = new Error('private database details')

		vi.mocked(prisma.conversation.create).mockRejectedValue(failure)
		vi.mocked(prisma.conversation.findMany).mockRejectedValue(failure)
		vi.mocked(prisma.conversation.deleteMany).mockRejectedValue(failure)
		vi.mocked(prisma.message.create).mockRejectedValue(failure)
		vi.mocked(prisma.message.deleteMany).mockRejectedValue(failure)

		const responses = [
			await request.post('/api/ai-chat/new-conversation').set('Cookie', cookie),
			await request.get('/api/ai-chat/get-conversations').set('Cookie', cookie),
			await request.delete(deleteConversationPath).set('Cookie', cookie),
			await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Hello' }),
			await request.delete(`${messagesPath}/${messageId}`).set('Cookie', cookie),
		]

		vi.mocked(prisma.conversation.findFirst).mockRejectedValue(failure)

		responses.push(await request.get(conversationPath).set('Cookie', cookie))

		for (const response of responses) {
			expect(response.status).toBe(500)
			expect(response.body).toEqual({ error: 'internal server error' })
		}
	})
})
