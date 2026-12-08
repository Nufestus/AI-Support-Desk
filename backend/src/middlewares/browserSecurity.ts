import { NextFunction, Request, Response } from 'express'
import AppError from '../common/appError'

export const allowedOrigins = () => {
	const defaultOrigins = 'http://localhost:3000,http://localhost:8080,http://localhost:8000'
	const configuredOrigins = process.env.CORS_ORIGINS ?? defaultOrigins

	return configuredOrigins
		.split(',')
		.map((origin) => origin.trim())
		.filter(Boolean)
}

// CORS alone does not prevent cross-origin requests from changing server state.
export const checkRequestOrigin = (req: Request, res: Response, next: NextFunction) => {
	const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(req.method)

	if (safeMethod) {
		return next()
	}

	const origin = req.get('origin')
	const untrustedOrigin = origin && !allowedOrigins().includes(origin)
	const crossSiteRequest = req.get('sec-fetch-site') === 'cross-site'

	if (untrustedOrigin || crossSiteRequest) {
		throw new AppError(403, 'Untrusted request origin')
	}

	next()
}
