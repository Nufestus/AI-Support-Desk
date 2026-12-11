'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { fetchWithAuth, type Order } from '@/lib/api'
import Icon from './icon'
import StatusBadge from './status-badge'
import OrderForm from './order-form'

function getProduct(order: Order) {
	if (typeof order.contents === 'string') return order.contents
	if (order.contents?.length) return order.contents.map((item) => item.name).join(', ')
	return 'Item details unavailable'
}

function getStatus(order: Order) {
	return order.status ? order.status[0] + order.status.slice(1).toLowerCase() : 'Unknown'
}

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
	const [creating, setCreating] = useState(false)
	const [savedOrder, setSavedOrder] = useState<Order | null>(null)
	const createButtonRef = useRef<HTMLButtonElement>(null)
	const createHeadingRef = useRef<HTMLHeadingElement>(null)

	useEffect(() => {
		if (creating) createHeadingRef.current?.focus()
	}, [creating])

	function closeForm() {
		setCreating(false)
		requestAnimationFrame(() => createButtonRef.current?.focus())
	}

	useEffect(() => {
		const controller = new AbortController()
		async function loadOrders() {
			try {
				setOrders(await fetchWithAuth<Order[]>('/order', { signal: controller.signal }))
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

	function clearFilters() {
		setSearch('')
		setStatus('All statuses')
		setDate('Any date')
		setPage(1)
	}
	const hasFilters = Boolean(search || status !== 'All statuses' || date !== 'Any date')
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
	const currentPage = Math.min(page, totalPages)
	const visibleOrders = filteredOrders.slice((currentPage - 1) * 8, currentPage * 8)

	if (creating) {
		return (
			<>
				<button type="button" className="back-link" onClick={closeForm}>
					← All orders
				</button>
				<div className="page-heading">
					<div>
						<h1 ref={createHeadingRef} tabIndex={-1}>
							New order
						</h1>
						<p>Add items and the total for this order.</p>
					</div>
				</div>
				<OrderForm
					onCancel={closeForm}
					onSaved={(order) => {
						setOrders((current) => [order, ...current])
						setSavedOrder(order)
						setError('')
						clearFilters()
						setRetry((current) => current + 1)
						closeForm()
					}}
				/>
			</>
		)
	}

	return (
		<>
			<div className="page-heading orders-heading">
				<div>
					<h1>Orders</h1>
					{!loading && !error && (
						<p className="order-count">
							{orders.length} {orders.length === 1 ? 'order' : 'orders'}
						</p>
					)}
				</div>
				<button
					type="button"
					className="button button-primary"
					ref={createButtonRef}
					onClick={() => {
						setSavedOrder(null)
						setCreating(true)
					}}
				>
					Create order <span aria-hidden="true">+</span>
				</button>
			</div>
			{savedOrder && (
				<p className="save-notice" role="status">
					Order #{savedOrder.orderNumber} created.{' '}
					<Link href={`/orders/${savedOrder.orderNumber}`}>
						View order <span aria-hidden="true">↗</span>
					</Link>
				</p>
			)}
			<section className="orders-section" aria-label="Order history">
				<div className="table-filters">
					<label className="search-field">
						<Icon name="search" size={18} />
						<span className="sr-only">Search orders</span>
						<input
							type="search"
							placeholder="Search by order or item"
							value={search}
							onChange={(event) => {
								setSearch(event.target.value)
								setPage(1)
							}}
						/>
					</label>
					<div className="filter-group">
						<label className="select-field">
							<span>Status</span>
							<select
								aria-label="Order status"
								value={status}
								onChange={(event) => {
									setStatus(event.target.value)
									setPage(1)
								}}
							>
								{['All statuses', 'Shipped', 'Delivered', 'Pending', 'Cancelled'].map((value) => (
									<option key={value}>{value}</option>
								))}
							</select>
							<Icon name="chevron" size={15} />
						</label>
						<label className="select-field">
							<span>Date</span>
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
							<Icon name="chevron" size={15} />
						</label>
					</div>
				</div>
				{hasFilters && (
					<div className="filter-summary">
						<span>
							{filteredOrders.length} {filteredOrders.length === 1 ? 'match' : 'matches'}
						</span>
						<button type="button" className="text-button" onClick={clearFilters}>
							Clear filters
						</button>
					</div>
				)}
				{loading ? (
					<div className="empty-state" role="status">
						<p>Loading your orders…</p>
					</div>
				) : error ? (
					<div className="empty-state" role="alert">
						<h2>Orders couldn’t be loaded</h2>
						<p>{error}</p>
						<button
							className="button"
							onClick={() => {
								setLoading(true)
								setRetry(retry + 1)
							}}
						>
							Try again
						</button>
					</div>
				) : visibleOrders.length === 0 ? (
					<div className="empty-state">
						<h2>{orders.length === 0 ? 'No orders yet' : 'No matching orders'}</h2>
						<p>
							{orders.length === 0
								? 'Create your first order to add items and track its progress.'
								: 'Try another order number, item, or filter.'}
						</p>
					</div>
				) : (
					<table className="orders-table">
						<caption className="sr-only">Your orders</caption>
						<thead>
							<tr>
								<th scope="col">Order</th>
								<th scope="col">Items</th>
								<th scope="col">Placed</th>
								<th scope="col">Total</th>
								<th scope="col">Status</th>
								<th scope="col">
									<span className="sr-only">Details</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{visibleOrders.map((order) => (
								<tr key={order.id}>
									<td className="order-reference">
										<Link href={`/orders/${order.orderNumber}`}>#{order.orderNumber}</Link>
									</td>
									<td className="order-product">{getProduct(order)}</td>
									<td className="order-date">
										{order.dateCreated ? (
											<time dateTime={order.dateCreated}>
												{new Date(order.dateCreated).toLocaleDateString('en-US', {
													month: 'short',
													day: 'numeric',
													year: 'numeric',
												})}
											</time>
										) : (
											'Not provided'
										)}
									</td>
									<td className="order-total">
										{order.price == null ? '—' : `$${order.price.toFixed(2)}`}
									</td>
									<td className="order-status">
										<StatusBadge status={getStatus(order)} />
									</td>
									<td className="order-action-cell">
										<Link
											className="order-action"
											href={`/orders/${order.orderNumber}`}
											aria-label={`View order #${order.orderNumber}`}
										>
											Details <span aria-hidden="true">↗</span>
										</Link>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
				{!loading && !error && (
					<footer className="pagination">
						<p>
							Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * 8 + 1}–
							{Math.min(currentPage * 8, filteredOrders.length)} of {filteredOrders.length}
						</p>
						<nav aria-label="Order pages">
							<button
								className="button pagination-previous"
								disabled={currentPage === 1}
								onClick={() => setPage(currentPage - 1)}
								aria-label="Previous page"
							>
								<span aria-hidden="true">←</span>
								<span>Previous</span>
							</button>
							<label className="page-jump">
								<span>Page</span>
								<select
									aria-label="Page"
									value={currentPage}
									onChange={(event) => setPage(Number(event.target.value))}
								>
									{Array.from({ length: totalPages }, (_, index) => (
										<option key={index + 1}>{index + 1}</option>
									))}
								</select>
								<span>of {totalPages}</span>
							</label>
							<button
								className="button pagination-next"
								disabled={currentPage === totalPages}
								onClick={() => setPage(currentPage + 1)}
								aria-label="Next page"
							>
								<span>Next</span>
								<span aria-hidden="true">→</span>
							</button>
						</nav>
					</footer>
				)}
			</section>
		</>
	)
}
