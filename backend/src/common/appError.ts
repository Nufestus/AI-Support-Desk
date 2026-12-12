export default class AppError extends Error {
	constructor(
		public readonly status: number,
		message: string,
		public readonly expose = false,
	) {
		super(message)
		this.name = 'AppError'
	}
}
