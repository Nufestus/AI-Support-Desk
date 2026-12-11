export type User = {
	id: string
	name: string
	email: string | null
}

export type Order = {
	id: string
	orderNumber: number
	contents?: string | { id: string; name: string; quantity: number }[]
	price?: number | null
	status?: string | null
	dateCreated?: string | null
	trackingNumber?: string | null
}

export class ApiError extends Error {
	constructor(
		message: string,
		public status: number,
	) {
		super(message)
	}
}

export async function fetchWithAuth<T>(path: string, options: RequestInit = {}): Promise<T> {
	const response = await fetch(`/api${path}`, {
		...options,
		credentials: 'include',
		cache: 'no-store',
	})

	if (response.status === 401) {
		window.dispatchEvent(new Event('auth:unauthorized'))
	}

	if (!response.ok) {
		let message = 'Unable to complete your request.'

		try {
			const error = await response.json()
			message = error.error || message
		} catch {
			message = 'The server is unavailable. Please try again.'
		}

		throw new ApiError(message, response.status)
	}

	if (response.status === 204) return undefined as T

	return response.json()
}
