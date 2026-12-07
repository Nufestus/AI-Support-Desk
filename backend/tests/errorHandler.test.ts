import { NextFunction, Request, Response } from 'express'
import { describe, expect, test, vi } from 'vitest'
import AppError from '../src/common/appError'
import errorHandler from '../src/middlewares/errorHandler'

const request = { method: 'GET', originalUrl: '/order' } as Request

const createResponse = () => ({
  headersSent: false,
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
})

describe('Error handler', () => {
  test('returns the public message for an expected error', () => {
    const response = createResponse()
    errorHandler(
      new AppError(404, 'order not found'),
      request,
      response as unknown as Response,
      vi.fn() as NextFunction,
    )

    expect(response.status).toHaveBeenCalledWith(404)
    expect(response.json).toHaveBeenCalledWith({ error: 'order not found' })
  })

  test('hides unexpected error details', () => {
    const response = createResponse()
    errorHandler(new Error('database password'), request, response as unknown as Response, vi.fn() as NextFunction)

    expect(response.status).toHaveBeenCalledWith(500)
    expect(response.json).toHaveBeenCalledWith({ error: 'internal server error' })
  })
})
