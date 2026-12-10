'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchWithAuth, type Order } from '@/lib/api'
import Icon from './icon'
import StatusBadge from './status-badge'

export default function OrdersTable() {
	const [orders, setOrders] = useState<Order[]>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState('')
	const [retry, setRetry] = useState(0)
	const [search, setSearch] = useState('')
	const [status, setStatus] = useState('All statuses')
	const [date, setDate] = useState('Any date')
	const [dateRangeEnd] = useState(() => Date.now())
	const [page, setPage] = useState(1)

	useEffect(() => {
		const controller = new AbortController()

		async function loadOrders() {
			try {
				const orders = await fetchWithAuth<Order[]>('/order', { signal: controller.signal })
				setOrders(orders)
				setError('')
			} catch (error) {
				if (controller.signal.aborted) return
				setError(error instanceof Error ? error.message : 'Unable to load orders.')
			} finally {
				if (!controller.signal.aborted) setLoading(false)
			}
		}

		void loadOrders()

		return () => controller.abort()
	}, [retry])

	function getProduct(order: Order) {
		if (typeof order.contents === 'string') return order.contents
		if (order.contents?.length) return order.contents.map((item) => item.name).join(', ')

		return 'Order items not provided'
	}

	function getStatus(order: Order) {
		if (!order.status) return 'Unknown'

		return order.status[0] + order.status.slice(1).toLowerCase()
	}

	const filteredOrders = orders.filter((order) => {
		const matchesSearch = `${order.orderNumber} ${getProduct(order)}`
			.toLowerCase()
			.includes(search.toLowerCase().replace('#', ''))
		const matchesStatus = status === 'All statuses' || getStatus(order) === status
		const matchesDate =
			date === 'Any date' ||
			Boolean(
				order.dateCreated && dateRangeEnd - new Date(order.dateCreated).getTime() <= 30 * 24 * 60 * 60 * 1000,
			)

		return matchesSearch && matchesStatus && matchesDate
	})

	const totalPages = Math.max(1, Math.ceil(filteredOrders.length / 8))
	const visibleOrders = filteredOrders.slice((page - 1) * 8, page * 8)
	const pageNumbers = [1, 2, 3, page, totalPages].filter(
		(number, index, values) => number <= totalPages && values.indexOf(number) === index,
	)

	return (
		<>
			<div className="page-heading orders-heading">
				<div>
					<h1>Orders</h1>
					<p>Search, track, and manage your recent orders.</p>
				</div>
				<span className="count-badge">{orders.length} total orders</span>
			</div>
			<section className="card orders-card" aria-label="Orders">
				<div className="table-filters">
					<label className="search-field">
						<Icon name="search" />
						<input
							aria-label="Search orders"
							placeholder="Search by order ID or product name"
							value={search}
							onChange={(event) => {
								setSearch(event.target.value)
								setPage(1)
							}}
						/>
					</label>

					<div className="filter-group">
						<label className="select-field">
							<Icon name="filter" />
							<select
								aria-label="Order status"
								value={status}
								onChange={(event) => {
									setStatus(event.target.value)
									setPage(1)
								}}
							>
								{['All statuses', 'Shipped', 'Delivered', 'Processing', 'Pending', 'Cancelled'].map(
									(value) => (
										<option key={value}>{value}</option>
									),
								)}
							</select>
							<Icon name="chevron" size={14} />
						</label>
						<label className="select-field">
							<Icon name="calendar" />
							<select
								aria-label="Order date"
								value={date}
								onChange={(event) => {
									setDate(event.target.value)
									setPage(1)
								}}
							>
								<option>Any date</option>
								<option>Last 30 days</option>
							</select>
							<Icon name="chevron" size={14} />
						</label>
					</div>
				</div>

				<div className="order-grid table-head" aria-hidden="true">
					<span>Order ID</span>
					<span>Product</span>
					<span>Order date</span>
					<span>Total</span>
					<span>Status</span>
					<span>Action</span>
				</div>

				{visibleOrders.map((order) => (
					<article className="order-grid order-row" key={order.id}>
						<Link href={`/orders/${order.orderNumber}`} className="order-number">
							#{order.orderNumber}
						</Link>
						<span className="order-product">{getProduct(order)}</span>
						<span className="order-date">
							{order.dateCreated
								? new Date(order.dateCreated).toLocaleDateString('en-US', {
										month: 'short',
										day: 'numeric',
										year: 'numeric',
									})
								: 'Not provided'}
						</span>
						<strong className="order-total">
							{order.price == null ? '—' : `$${order.price.toFixed(2)}`}
						</strong>
						<div className="order-status">
							<StatusBadge status={getStatus(order)} />
						</div>
						<Link href={`/orders/${order.orderNumber}`} className="button order-action">
							View details
						</Link>
					</article>
				))}

				{loading && (
					<p className="empty-state" role="status">
						Loading your orders…
					</p>
				)}
				{error && (
					<div className="empty-state" role="alert">
						<p>{error}</p>
						<button className="button" onClick={() => setRetry(retry + 1)}>
							Try again
						</button>
					</div>
				)}
				{!loading && !error && visibleOrders.length === 0 && (
					<p className="empty-state">
						{orders.length === 0 ? 'You do not have any orders yet.' : 'No orders match your search.'}
					</p>
				)}

				<footer className="pagination">
					<p>
						Showing {filteredOrders.length === 0 ? 0 : (page - 1) * 8 + 1}–
						{Math.min(page * 8, filteredOrders.length)} of {filteredOrders.length} orders
					</p>
					<nav aria-label="Order pages">
						<button className="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
							Previous
						</button>
						{pageNumbers.map((number, index) => (
							<span className="page-number" key={number}>
								{index === 3 && totalPages > 4 && <span className="page-ellipsis">…</span>}
								<button
									className={page === number ? 'button page-active' : 'button'}
									aria-current={page === number ? 'page' : undefined}
									onClick={() => setPage(number)}
								>
									{number}
								</button>
							</span>
						))}
						<button className="button" disabled={page === totalPages} onClick={() => setPage(page + 1)}>
							Next
						</button>
					</nav>
				</footer>
			</section>
		</>
	)
}
