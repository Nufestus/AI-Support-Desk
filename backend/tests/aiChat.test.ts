import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'

vi.mock('../src/services/db', () => ({
	prisma: {
		session: { findUnique: vi.fn() },
		conversation: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
		message: { create: vi.fn(), deleteMany: vi.fn() },
	},
}))

const request = supertest(app)
const cookie = `session=${'a'.repeat(64)}`

const userId = '019b0123-1234-7123-8123-012345678901'
const conversationId = '019b0123-1234-7123-8123-012345678902'
const messageId = '019b0123-1234-7123-8123-012345678903'

const conversation = { id: conversationId, userId }
const message = { id: messageId, conversationId, role: 'user', content: 'Where is my order?' }

const conversationPath = `/api/ai-chat/get-conversation/${conversationId}`
const messagesPath = `/api/ai-chat/conversation/${conversationId}/messages`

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

	vi.mocked(prisma.message.create).mockResolvedValue(message as never)
	vi.mocked(prisma.message.deleteMany).mockResolvedValue({ count: 1 })
})

describe('AI chat routes', () => {
	test('requires authentication for all chat endpoints', async () => {
		const responses = await Promise.all([
			request.post('/api/ai-chat/new-conversation'),
			request.get('/api/ai-chat/get-conversations'),
			request.get(conversationPath),
			request.post(messagesPath).send({ role: 'user', content: 'Hello' }),
			request.delete(`${messagesPath}/${messageId}`),
		])

		for (const response of responses) {
			expect(response.status).toBe(401)
		}

		expect(prisma.conversation.create).not.toHaveBeenCalled()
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

	test('adds a validated message to an owned conversation', async () => {
		const response = await request
			.post(messagesPath)
			.set('Cookie', cookie)
			.send({ role: 'user', content: ' Where is my order? ' })

		expect(response.status).toBe(201)
		expect(response.body).toEqual(message)
		expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
			where: { id: conversationId, userId },
			select: { id: true },
		})
		expect(prisma.message.create).toHaveBeenCalledWith({
			data: {
				conversation: { connect: { id: conversationId, userId } },
				role: 'user',
				content: message.content,
			},
		})
	})

	test('denies adding messages to an inaccessible conversation', async () => {
		vi.mocked(prisma.conversation.findFirst).mockResolvedValue(null)

		const response = await request.post(messagesPath).set('Cookie', cookie).send({ role: 'user', content: 'Hello' })

		expect(response.status).toBe(403)
		expect(prisma.message.create).not.toHaveBeenCalled()
	})

	test.each([
		{ role: 'system', content: 'Hello' },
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
		vi.mocked(prisma.message.create).mockRejectedValue(failure)
		vi.mocked(prisma.message.deleteMany).mockRejectedValue(failure)

		const responses = [
			await request.post('/api/ai-chat/new-conversation').set('Cookie', cookie),
			await request.get('/api/ai-chat/get-conversations').set('Cookie', cookie),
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
