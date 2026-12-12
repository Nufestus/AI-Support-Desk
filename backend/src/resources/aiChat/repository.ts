import { prisma } from '../../services/db'
import AppError from '../../common/appError'

export const chatRepository = {
	async createConversation(userId: string) {
		return await prisma.conversation.create({
			data: { userId },
		})
	},

	async getConversations(userId: string) {
		return await prisma.conversation.findMany({
			where: { userId },
			orderBy: { id: 'desc' },
		})
	},

	async getConversationById(conversationId: string, userId: string) {
		return await prisma.conversation.findFirst({
			where: { id: conversationId, userId },
			include: {
				messages: {
					orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
				},
			},
		})
	},

	async findConversationForUser(conversationId: string, userId: string) {
		return await prisma.conversation.findFirst({
			where: { id: conversationId, userId },
			select: { id: true },
		})
	},

	async deleteConversation(conversationId: string, userId: string) {
		return await prisma.conversation.deleteMany({
			where: { id: conversationId, userId },
		})
	},

	async getRecentMessages(conversationId: string, userId: string, currentMessageId: string) {
		const messages = await prisma.message.findMany({
			where: { conversationId, conversation: { userId }, id: { not: currentMessageId } },
			select: { role: true, content: true },
			orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
			take: 12,
		})
		return [...messages].reverse()
	},

	async saveMessage(
		conversationId: string,
		userId: string,
		role: 'user' | 'assistant',
		content: string,
		timestamp = new Date(),
	) {
		try {
			return await prisma.message.create({
				data: {
					conversation: { connect: { id: conversationId, userId } },
					role,
					content,
					timestamp,
				},
			})
		} catch (error) {
			if (
				error &&
				typeof error === 'object' &&
				'code' in error &&
				(error.code === 'P2025' || error.code === 'P2003')
			) {
				throw new AppError(404, 'Conversation no longer exists')
			}
			throw error
		}
	},

	async deleteMessage(messageId: string, conversationId: string, userId: string) {
		return await prisma.message.deleteMany({
			where: {
				id: messageId,
				conversationId,
				conversation: { userId },
			},
		})
	},
}
