'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchWithAuth, type Order } from '@/lib/api'
import StatusBadge from './status-badge'

export default function OrderDetails({ orderNumber }: { orderNumber: string }) {
	const [order, setOrder] = useState<Order | null>(null)
	const [error, setError] = useState('')

	useEffect(() => {
		const controller = new AbortController()

		async function loadOrder() {
			try {
				const order = await fetchWithAuth<Order>(`/order/${encodeURIComponent(orderNumber)}`, {
					signal: controller.signal,
				})
				setOrder(order)
			} catch (error) {
				if (controller.signal.aborted) return
				setError(error instanceof Error ? error.message : 'Unable to load this order.')
			}
		}

		void loadOrder()

		return () => controller.abort()
	}, [orderNumber])

	if (error)
		return (
			<main className="page-container">
				<p role="alert">{error}</p>
				<Link className="button" href="/orders">
					Back to orders
				</Link>
			</main>
		)
	if (!order)
		return (
			<main className="page-container" role="status">
				Loading your order…
			</main>
		)

	let status = 'Unknown'
	if (order.status) status = order.status[0] + order.status.slice(1).toLowerCase()

	return (
		<main className="page-container order-profile">
			<div className="breadcrumbs">
				<Link href="/orders">Orders</Link>
				<span>›</span>
				<span>Order #{order.orderNumber}</span>
			</div>

			<div className="page-heading order-heading">
				<div>
					<div className="title-status">
						<h1>Order #{order.orderNumber}</h1>
						<StatusBadge status={status} />
					</div>
					{order.dateCreated && <p>Placed {new Date(order.dateCreated).toLocaleDateString()}</p>}
				</div>
				<div className="heading-actions">
					<Link className="button" href="/orders">
						Back to orders
					</Link>
					<Link className="button button-primary" href="/assistant">
						Ask AI Assistant
					</Link>
				</div>
			</div>

			<div className="order-columns">
				<section className="card detail-card">
					<div className="card-heading">
						<h2>Items</h2>
					</div>
					{typeof order.contents === 'string' && <p className="item-row">{order.contents}</p>}
					{Array.isArray(order.contents) &&
						order.contents.map((item) => (
							<div className="item-row" key={item.id}>
								<h3 className="item-description">{item.name}</h3>
								<span>Qty {item.quantity}</span>
							</div>
						))}
					{(!order.contents || order.contents.length === 0) && (
						<p className="empty-state">Item details are not available.</p>
					)}
				</section>
				<div className="card-stack">
					<section className="card detail-card">
						<div className="card-heading">
							<h2>Shipping</h2>
						</div>
						<p className="field-label tracking-label">Tracking number</p>
						<p>{order.trackingNumber || 'Not provided'}</p>
					</section>
					<section className="card detail-card">
						<div className="card-heading">
							<h2>Total</h2>
							<strong>{order.price == null ? 'Not provided' : `$${order.price.toFixed(2)}`}</strong>
						</div>
					</section>
				</div>
			</div>
		</main>
	)
}
