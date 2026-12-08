export type AuthenticatedUser = {
	id: string
	name: string
	email: string | null
}

declare global {
	namespace Express {
		interface Request {
			user?: AuthenticatedUser
		}
	}
}
