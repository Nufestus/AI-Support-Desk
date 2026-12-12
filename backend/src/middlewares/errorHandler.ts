import { NextFunction, Request, Response } from 'express'
import AppError from '../common/appError'
import logger from '../common/logger'

// Express and body-parser errors may carry an HTTP status and a safe-to-expose message.
type HttpError = Error & { status: number; expose?: boolean }

const isHttpError = (err: unknown): err is HttpError =>
	err instanceof Error && 'status' in err && typeof err.status === 'number'

// Express recognises error handlers by their 4 arguments, so `next` must stay
const errorHandler = (err: unknown, req: Request, res: Response, next: NextFunction) => {
	if (res.headersSent) {
		return next(err)
	}

	const httpError = isHttpError(err) && err.status >= 400 && err.status < 600 ? err : null
	const status = httpError?.status ?? 500

	if (status >= 500) {
		logger.error({ err }, `${req.method} ${req.originalUrl} failed`)
	}

	const publicServiceError = err instanceof AppError && err.expose
	const message =
		status >= 500 && !publicServiceError
			? 'internal server error'
			: err instanceof AppError
				? err.message
				: httpError?.expose
					? httpError.message
					: 'request failed'

	res.status(status).json({ error: message })
}

export default errorHandler
