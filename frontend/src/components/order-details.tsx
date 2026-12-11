'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { fetchWithAuth, type Order } from '@/lib/api'
import StatusBadge from './status-badge'
import OrderForm from './order-form'

export default function OrderDetails({ orderNumber }: { orderNumber: string }) {
	const [order, setOrder] = useState<Order | null>(null)
	const [error, setError] = useState('')
	const [editing, setEditing] = useState(false)
	const [saved, setSaved] = useState(false)
	const editButtonRef = useRef<HTMLButtonElement>(null)
	const editHeadingRef = useRef<HTMLHeadingElement>(null)

	useEffect(() => {
		if (editing) editHeadingRef.current?.focus()
	}, [editing])

	function closeForm() {
		setEditing(false)
		requestAnimationFrame(() => editButtonRef.current?.focus())
	}
	useEffect(() => {
		const controller = new AbortController()
		async function loadOrder() {
			try {
				setOrder(
					await fetchWithAuth<Order>(`/order/${encodeURIComponent(orderNumber)}`, {
						signal: controller.signal,
					}),
				)
			} catch (error) {
				if (!controller.signal.aborted)
					setError(error instanceof Error ? error.message : 'Unable to load this order.')
			}
		}
		void loadOrder()
		return () => controller.abort()
	}, [orderNumber])

	if (error)
		return (
			<main id="main" className="page-container">
				<Link className="back-link" href="/orders">
					← All orders
				</Link>
				<div className="empty-state">
					<h1>Order unavailable</h1>
					<p role="alert">{error}</p>
				</div>
			</main>
		)
	if (!order)
		return (
			<main id="main" className="page-container">
				<Link className="back-link" href="/orders">
					← All orders
				</Link>
				<div className="page-heading">
					<h1>Order details</h1>
				</div>
				<p role="status" className="muted">
					Loading your order…
				</p>
			</main>
		)
	if (editing) {
		return (
			<main id="main" className="page-container">
				<button type="button" className="back-link" onClick={closeForm}>
					← Order #{order.orderNumber}
				</button>
				<div className="page-heading">
					<div>
						<h1 ref={editHeadingRef} tabIndex={-1}>
							Edit order #{order.orderNumber}
						</h1>
						<p>Update items, total, status, or tracking details.</p>
					</div>
				</div>
				<OrderForm
					order={order}
					onCancel={closeForm}
					onSaved={(updated) => {
						setOrder(updated)
						setSaved(true)
						closeForm()
					}}
				/>
			</main>
		)
	}
	const status = order.status ? order.status[0] + order.status.slice(1).toLowerCase() : 'Unknown'
	return (
		<main id="main" className="page-container order-profile">
			<Link className="back-link" href="/orders">
				<span aria-hidden="true">←</span> All orders
			</Link>
			<div className="page-heading order-heading">
				<div>
					<div className="title-status">
						<h1>Order #{order.orderNumber}</h1>
						<StatusBadge status={status} />
					</div>
					{order.dateCreated && (
						<p>
							Placed{' '}
							<time dateTime={order.dateCreated}>
								{new Date(order.dateCreated).toLocaleDateString('en-US', {
									month: 'long',
									day: 'numeric',
									year: 'numeric',
								})}
							</time>
						</p>
					)}
				</div>
				<div className="order-heading-actions">
					<button
						type="button"
						className="button button-primary"
						ref={editButtonRef}
						onClick={() => {
							setSaved(false)
							setEditing(true)
						}}
					>
						Edit order
					</button>
					<Link className="button" href="/assistant">
						Open support <span aria-hidden="true">↗</span>
					</Link>
				</div>
			</div>
			{saved && (
				<p className="save-notice" role="status">
					Changes saved to order #{order.orderNumber}.
				</p>
			)}
			<div className="order-columns">
				<section className="detail-section">
					<div className="section-heading">
						<h2>Order items</h2>
						<span>Quantity</span>
					</div>
					{typeof order.contents === 'string' && <p className="item-row">{order.contents}</p>}
					{Array.isArray(order.contents) && (
						<ul className="item-list">
							{order.contents.map((item) => (
								<li className="item-row" key={item.id}>
									<h3>{item.name}</h3>
									<span>{item.quantity}</span>
								</li>
							))}
						</ul>
					)}
					{(!order.contents || order.contents.length === 0) && (
						<p className="detail-empty">Item details are not available for this order.</p>
					)}
				</section>
				<aside className="order-summary" aria-label="Order summary">
					<section className="detail-section">
						<h2>Tracking</h2>
						<p className="field-label">Tracking number</p>
						<p className="tracking-number">{order.trackingNumber || 'Not provided'}</p>
					</section>
					<section className="detail-section order-total-section">
						<h2>Order total</h2>
						<p>{order.price == null ? 'Not provided' : `$${order.price.toFixed(2)}`}</p>
					</section>
				</aside>
			</div>
		</main>
	)
}
