import { z } from 'zod'

const authenticatedUserSchema = z.object({
	id: z.string().uuid(),
})

export const newConversationSchema = z.object({
	user: authenticatedUserSchema,
})

export const getConversationsSchema = z.object({
	user: authenticatedUserSchema,
})

export const getConversationByIdSchema = z.object({
	params: z.object({
		conversationId: z.string().uuid(),
	}),
	user: authenticatedUserSchema,
})

export const deleteConversationSchema = getConversationByIdSchema

export const addMessageSchema = z.object({
	params: z.object({
		conversationId: z.string().uuid(),
	}),
	body: z.object({
		role: z.literal('user'),
		content: z.string().trim().min(1).max(1000),
	}),
	user: authenticatedUserSchema,
})

export const deleteMessageSchema = z.object({
	params: z.object({
		messageId: z.string().uuid(),
		conversationId: z.string().uuid(),
	}),
	user: authenticatedUserSchema,
})
