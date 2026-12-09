import { prisma } from '../../services/db'
import { z } from 'zod'
import { addMessageSchema } from './schema'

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

	async addMessageToConversation(
		conversationId: string,
		userId: string,
		message: z.infer<typeof addMessageSchema>['body'],
	) {
		return await prisma.message.create({
			data: {
				conversation: {
					connect: { id: conversationId, userId },
				},
				role: message.role,
				content: message.content,
			},
		})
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
