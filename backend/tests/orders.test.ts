import supertest from 'supertest'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import app from '../src/app'
import { prisma } from '../src/services/db'

vi.mock('../src/services/db', () => ({
	prisma: {
		order: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
		session: { findUnique: vi.fn() },
	},
}))

const request = supertest(app)
const cookie = `session=${'a'.repeat(64)}`
const contents = [{ name: 'Keyboard', quantity: 2 }]
const order = {
	id: '019b0123-1234-7123-8123-012345678901',
	orderNumber: 42,
	ownerId: 'user-id',
	price: 49.99,
	status: 'PENDING',
	trackingNumber: 'tracking-42',
	contents: [{ id: 'content-id', ...contents[0] }],
}

beforeEach(() => {
	vi.resetAllMocks()
	vi.mocked(prisma.session.findUnique).mockResolvedValue({
		tokenHash: 'hash',
		userId: 'user-id',
		expiresAt: new Date(Date.now() + 60000),
		user: { id: 'user-id', name: 'Alice', email: 'alice@example.com' },
	} as never)
})

describe('Reading orders', () => {
	test('returns item records and scopes number lookup to the authenticated owner', async () => {
		vi.mocked(prisma.order.findUnique).mockResolvedValue(order as never)
		const response = await request.get('/api/order/42').set('Cookie', cookie)
		expect(response.status).toBe(200)
		expect(response.body).toEqual(order)
		expect(prisma.order.findUnique).toHaveBeenCalledWith({
			where: { orderNumber: 42, ownerId: 'user-id' },
			include: { contents: true },
		})
	})

	test('includes items when looking up an order by UUID', async () => {
		vi.mocked(prisma.order.findUnique).mockResolvedValue(order as never)
		const response = await request.get(`/api/order/id/${order.id}`).set('Cookie', cookie)
		expect(response.status).toBe(200)
		expect(prisma.order.findUnique).toHaveBeenCalledWith({
			where: { id: order.id, ownerId: 'user-id' },
			include: { contents: true },
		})
	})

	test('rejects an invalid order number before querying', async () => {
		const response = await request.get('/api/order/not-a-number').set('Cookie', cookie)
		expect(response.status).toBe(400)
		expect(response.body).toEqual({ error: 'Invalid request parameters' })
		expect(prisma.order.findUnique).not.toHaveBeenCalled()
	})

	test('returns 404 for a missing order', async () => {
		vi.mocked(prisma.order.findUnique).mockResolvedValue(null)
		expect((await request.get('/api/order/42').set('Cookie', cookie)).status).toBe(404)
	})

	test('lists only the signed-in user orders with their items, newest first', async () => {
		vi.mocked(prisma.order.findMany).mockResolvedValue([order] as never)
		const response = await request.get('/api/order').set('Cookie', cookie)
		expect(response.status).toBe(200)
		expect(response.body).toEqual([order])
		expect(prisma.order.findMany).toHaveBeenCalledWith({
			where: { ownerId: 'user-id' },
			include: { contents: true },
			orderBy: [{ dateCreated: { sort: 'desc', nulls: 'last' } }, { orderNumber: 'desc' }],
		})
	})
})

describe('Creating orders', () => {
	test('creates an order and its items together using session ownership and server-generated fields', async () => {
		vi.mocked(prisma.order.create).mockResolvedValue(order as never)
		const response = await request
			.post('/api/order/createOrder')
			.set('Cookie', cookie)
			.send({
				price: 49.99,
				contents: [{ name: ' Keyboard ', quantity: 2 }],
				ownerId: 'another-user',
				orderNumber: 100,
				status: 'DELIVERED',
			})
		expect(response.status).toBe(201)
		expect(response.body).toEqual(order)
		expect(prisma.order.create).toHaveBeenCalledWith({
			data: { price: 49.99, ownerId: 'user-id', contents: { create: contents } },
			include: { contents: true },
		})
	})

	test.each([
		{ price: 0, contents },
		{ price: -1, contents },
		{ price: '49.99', contents },
		{ price: 49.99, contents: [] },
		{ price: 49.99, contents: 'Keyboard' },
		{ price: 49.99, contents: [{ name: ' ', quantity: 1 }] },
		{ price: 49.99, contents: [{ name: 'x'.repeat(101), quantity: 1 }] },
		{ price: 49.99, contents: [{ name: 'Keyboard', quantity: 0 }] },
		{ price: 49.99, contents: [{ name: 'Keyboard', quantity: -1 }] },
		{ price: 49.99, contents: [{ name: 'Keyboard', quantity: 1.5 }] },
		{ price: 49.99, contents: [{ name: 'Keyboard', quantity: 2147483648 }] },
		{ price: 49.99, contents: Array.from({ length: 101 }, () => contents[0]) },
	])('rejects invalid creation data: %j', async (body) => {
		const response = await request.post('/api/order/createOrder').set('Cookie', cookie).send(body)
		expect(response.status).toBe(400)
		expect(prisma.order.create).not.toHaveBeenCalled()
	})

	test('requires authentication before creating an order', async () => {
		expect((await request.post('/api/order/createOrder').send({ price: 49.99, contents })).status).toBe(401)
		expect(prisma.order.create).not.toHaveBeenCalled()
	})
})

describe('Editing orders', () => {
	test('atomically replaces items and updates editable fields without changing ownership', async () => {
		const body = {
			contents: [{ name: 'Mouse', quantity: 3 }],
			price: 75,
			status: 'SHIPPED',
			trackingNumber: 'TRACK-42',
		}
		const updated = { ...order, ...body, contents: [{ id: 'new-content-id', ...body.contents[0] }] }
		vi.mocked(prisma.order.update).mockResolvedValue(updated as never)
		const response = await request
			.patch('/api/order/42')
			.set('Cookie', cookie)
			.send({ ...body, ownerId: 'another-user', orderNumber: 999 })
		expect(response.status).toBe(200)
		expect(response.body).toEqual(updated)
		expect(prisma.order.update).toHaveBeenCalledWith({
			where: { orderNumber: 42, ownerId: 'user-id' },
			data: { ...body, contents: { deleteMany: {}, create: body.contents } },
			include: { contents: true },
		})
	})

	test('supports a partial update without replacing items', async () => {
		vi.mocked(prisma.order.update).mockResolvedValue({ ...order, status: 'DELIVERED' } as never)
		const response = await request.patch('/api/order/42').set('Cookie', cookie).send({ status: 'DELIVERED' })
		expect(response.status).toBe(200)
		expect(prisma.order.update).toHaveBeenCalledWith({
			where: { orderNumber: 42, ownerId: 'user-id' },
			data: { status: 'DELIVERED' },
			include: { contents: true },
		})
	})

	test('returns 404 when an order is missing or belongs to another user', async () => {
		vi.mocked(prisma.order.update).mockRejectedValue({ code: 'P2025' })
		const response = await request.patch('/api/order/42').set('Cookie', cookie).send({ contents })
		expect(response.status).toBe(404)
		expect(response.body).toEqual({ error: 'Order not found' })
		expect(prisma.order.update).toHaveBeenCalledWith({
			where: { orderNumber: 42, ownerId: 'user-id' },
			data: { contents: { deleteMany: {}, create: contents } },
			include: { contents: true },
		})
	})

	test('returns an actionable conflict for an already-used tracking number', async () => {
		vi.mocked(prisma.order.update).mockRejectedValue({ code: 'P2002' })
		const response = await request.patch('/api/order/42').set('Cookie', cookie).send({ trackingNumber: 'taken' })
		expect(response.status).toBe(409)
		expect(response.body).toEqual({ error: 'This tracking number is already in use' })
	})

	test('reports database errors without exposing internal details', async () => {
		vi.mocked(prisma.order.update).mockRejectedValue(new Error('database details'))
		const response = await request.patch('/api/order/42').set('Cookie', cookie).send({ price: 20 })
		expect(response.status).toBe(500)
		expect(response.body).toEqual({ error: 'internal server error' })
	})

	test.each([
		{},
		{ ownerId: 'another-user' },
		{ contents: 'Changed' },
		{ contents: [] },
		{ contents: [{ name: 'Keyboard', quantity: 1.5 }] },
		{ price: 0 },
		{ status: 'PROCESSING' },
		{ trackingNumber: ' ' },
		{ trackingNumber: 'x'.repeat(201) },
	])('rejects an empty or invalid patch before writing: %j', async (body) => {
		const response = await request.patch('/api/order/42').set('Cookie', cookie).send(body)
		expect(response.status).toBe(400)
		expect(prisma.order.update).not.toHaveBeenCalled()
	})

	test('requires authentication before editing an order', async () => {
		expect((await request.patch('/api/order/42').send({ price: 10 })).status).toBe(401)
		expect(prisma.order.update).not.toHaveBeenCalled()
	})
})

describe('Deleting orders', () => {
	test('prevents deleting another user orders', async () => {
		vi.mocked(prisma.order.deleteMany).mockResolvedValue({ count: 0 })
		expect((await request.delete('/api/order/42').set('Cookie', cookie)).status).toBe(404)
		expect(prisma.order.deleteMany).toHaveBeenCalledWith({ where: { orderNumber: 42, ownerId: 'user-id' } })
	})
})
