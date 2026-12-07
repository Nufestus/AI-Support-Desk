import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'

vi.mock('../src/services/db', () => ({ prisma: { order: { findUnique: vi.fn() } } }))

const request = supertest(app)
const findUnique = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(prisma.order.findUnique).mockImplementation(findUnique)
})

describe('GET /api/order/:orderNumber', () => {
  test('looks up an order by its number', async () => {
    const order = { id: 'order-id', number: 42, ownerId: 'user-id', Contents: 'Example' }
    findUnique.mockResolvedValue(order)

    const response = await request.get('/api/order/42')

    expect(response.status).toBe(200)
    expect(response.body).toEqual(order)
    expect(findUnique).toHaveBeenCalledWith({ where: { number: 42 } })
  })

  test('rejects an invalid order number', async () => {
    const response = await request.get('/api/order/not-a-number')

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid order number' })
    expect(findUnique).not.toHaveBeenCalled()
  })

  test('returns 404 when the order number does not exist', async () => {
    findUnique.mockResolvedValue(null)

    const response = await request.get('/api/order/42')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ error: 'order not found' })
  })
})
