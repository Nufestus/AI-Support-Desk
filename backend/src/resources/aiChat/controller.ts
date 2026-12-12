import { NextFunction, Request, Response } from 'express'
import AppError from '../../common/appError'
import { chatRepository } from './repository'
import { chatService } from './service'
import * as zd from './schema'
import { removePolicyReferences } from '../../services/rag/responses'

export const aiChatController = {
	async newConversation(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.newConversationSchema.safeParse({ user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request body')
			}

			const userId = result.data.user.id

			const conversation = await chatRepository.createConversation(userId)

			res.status(201).json(conversation)
		} catch (error) {
			next(error)
		}
	},

	async getConversations(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.getConversationsSchema.safeParse({ user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request parameters')
			}

			const userId = result.data.user.id

			const conversations = await chatRepository.getConversations(userId)

			res.status(200).json(conversations)
		} catch (error) {
			next(error)
		}
	},

	async getConversationById(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.getConversationByIdSchema.safeParse({ params: req.params, user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request parameters')
			}

			const userId = result.data.user.id
			const conversationId = result.data.params.conversationId

			const conversation = await chatRepository.getConversationById(conversationId, userId)

			if (!conversation) {
				throw new AppError(404, 'Conversation not found')
			}

			res.status(200).json({
				...conversation,
				messages: conversation.messages.map((message) => ({
					...message,
					content: message.role === 'assistant' ? removePolicyReferences(message.content) : message.content,
				})),
			})
		} catch (error) {
			next(error)
		}
	},

	async deleteConversation(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.deleteConversationSchema.safeParse({ params: req.params, user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request parameters')
			}

			const deleted = await chatRepository.deleteConversation(
				result.data.params.conversationId,
				result.data.user.id,
			)

			if (!deleted.count) {
				throw new AppError(404, 'Conversation not found')
			}

			res.status(204).send()
		} catch (error) {
			next(error)
		}
	},

	async addMessage(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.addMessageSchema.safeParse({ params: req.params, body: req.body, user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request body or parameters')
			}

			const userId = result.data.user.id
			const conversationId = result.data.params.conversationId

			const reply = await chatService.sendMessage(conversationId, userId, result.data.body.content)

			res.status(201).json(reply)
		} catch (error) {
			next(error)
		}
	},

	async deleteMessage(req: Request, res: Response, next: NextFunction) {
		try {
			const result = zd.deleteMessageSchema.safeParse({ params: req.params, user: req.user })

			if (!result.success) {
				throw new AppError(400, 'Invalid request parameters')
			}

			const userId = result.data.user.id
			const conversationId = result.data.params.conversationId
			const messageId = result.data.params.messageId

			await chatService.checkUserAccessToConversation(conversationId, userId)

			const deletedMessage = await chatRepository.deleteMessage(messageId, conversationId, userId)

			if (!deletedMessage.count) {
				throw new AppError(404, 'Message not found')
			}

			res.status(204).send()
		} catch (error) {
			next(error)
		}
	},
}
