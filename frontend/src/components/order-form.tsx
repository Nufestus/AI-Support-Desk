'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { fetchWithAuth, type Order } from '@/lib/api'

type ItemDraft = { key: number; name: string; quantity: string }

export default function OrderForm({
	order,
	onSaved,
	onCancel,
}: {
	order?: Order
	onSaved: (order: Order) => void
	onCancel: () => void
}) {
	const formId = useId()
	const formRef = useRef<HTMLFormElement>(null)
	const errorRef = useRef<HTMLParagraphElement>(null)
	const [items, setItems] = useState<ItemDraft[]>(() => {
		if (Array.isArray(order?.contents) && order.contents.length) {
			return order.contents.map((item, key) => ({ key, name: item.name, quantity: String(item.quantity) }))
		}
		return [{ key: 0, name: typeof order?.contents === 'string' ? order.contents : '', quantity: '1' }]
	})
	const nextKey = useRef(items.length)
	const [price, setPrice] = useState(order?.price == null ? '' : order.price.toFixed(2))
	const [status, setStatus] = useState(order?.status || '')
	const [trackingNumber, setTrackingNumber] = useState(order?.trackingNumber || '')
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState('')

	function changeItem(key: number, values: Partial<ItemDraft>) {
		setItems((current) => current.map((item) => (item.key === key ? { ...item, ...values } : item)))
	}

	function focusItem(key: number) {
		requestAnimationFrame(() => {
			formRef.current?.querySelector<HTMLInputElement>(`[data-item-key="${key}"] input`)?.focus()
		})
	}

	function addItem() {
		const key = nextKey.current++
		setItems((current) => [...current, { key, name: '', quantity: '1' }])
		focusItem(key)
	}

	function removeItem(key: number) {
		const index = items.findIndex((item) => item.key === key)
		const remaining = items.filter((item) => item.key !== key)
		setItems(remaining)
		focusItem(remaining[Math.min(index, remaining.length - 1)].key)
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (submitting) return
		setSubmitting(true)
		setError('')
		try {
			const saved = await fetchWithAuth<Order>(order ? `/order/${order.orderNumber}` : '/order/createOrder', {
				method: order ? 'PATCH' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...(order && price === '' ? {} : { price: Number(price) }),
					contents: items.map((item) => ({ name: item.name.trim(), quantity: Number(item.quantity) })),
					...(order && status ? { status } : {}),
					...(order && trackingNumber.trim() ? { trackingNumber: trackingNumber.trim() } : {}),
				}),
			})
			onSaved(saved)
		} catch (error) {
			setError(error instanceof Error ? error.message : 'Unable to save this order. Please try again.')
			requestAnimationFrame(() => errorRef.current?.focus())
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<form ref={formRef} className="order-form" onSubmit={handleSubmit} aria-busy={submitting}>
			<fieldset disabled={submitting} className="order-form-fields">
				<legend className="sr-only">{order ? 'Edit order details' : 'New order details'}</legend>
				<div className="order-form-grid">
					<section className="detail-section" aria-labelledby={`${formId}-items-heading`}>
						<div className="section-heading">
							<h2 id={`${formId}-items-heading`}>Items</h2>
							<span>{items.length} of 100</span>
						</div>
						<div className="order-item-fields">
							{items.map((item, index) => (
								<div className="order-item-draft" key={item.key} data-item-key={item.key}>
									<label className="form-field item-name-field">
										<span>Item {index + 1}</span>
										<input
											name={`item-${item.key}-name`}
											value={item.name}
											onChange={(event) => changeItem(item.key, { name: event.target.value })}
											placeholder="Item name"
											maxLength={100}
											pattern=".*\S.*"
											title="Enter an item name."
											required
										/>
									</label>
									<label className="form-field item-quantity-field">
										<span>
											Quantity<span className="sr-only"> for item {index + 1}</span>
										</span>
										<input
											name={`item-${item.key}-quantity`}
											type="number"
											inputMode="numeric"
											min={1}
											max={2147483647}
											step={1}
											value={item.quantity}
											onChange={(event) => changeItem(item.key, { quantity: event.target.value })}
											required
										/>
									</label>
									<button
										type="button"
										className="text-button remove-item"
										disabled={items.length === 1}
										aria-label={`Remove item ${index + 1}`}
										onClick={() => removeItem(item.key)}
									>
										Remove
									</button>
								</div>
							))}
						</div>
						<button
							type="button"
							className="button add-item"
							disabled={items.length >= 100}
							onClick={addItem}
						>
							<span aria-hidden="true">+</span> Add item
						</button>
						<p className="sr-only" role="status">
							{items.length} {items.length === 1 ? 'item' : 'items'} in this order.
						</p>
					</section>
					<section
						className="detail-section order-form-summary"
						aria-labelledby={`${formId}-details-heading`}
					>
						<h2 id={`${formId}-details-heading`}>Order details</h2>
						<label className="form-field">
							<span>Order total (USD)</span>
							<input
								name="price"
								type="number"
								inputMode="decimal"
								min="0.01"
								step="0.01"
								placeholder="0.00"
								value={price}
								onChange={(event) => setPrice(event.target.value)}
								required={!order || order.price != null}
							/>
						</label>
						{order ? (
							<>
								<label className="form-field">
									<span>Status</span>
									<select
										name="status"
										value={status}
										onChange={(event) => setStatus(event.target.value)}
									>
										{!order.status && <option value="">Not recorded</option>}
										<option value="PENDING">Pending</option>
										<option value="SHIPPED">Shipped</option>
										<option value="DELIVERED">Delivered</option>
										<option value="CANCELLED">Cancelled</option>
									</select>
								</label>
								<label className="form-field">
									<span>Tracking number</span>
									<input
										name="trackingNumber"
										value={trackingNumber}
										onChange={(event) => setTrackingNumber(event.target.value)}
										maxLength={200}
										pattern=".*\S.*"
										required={Boolean(order.trackingNumber)}
									/>
								</label>
								{(order.price == null || !order.trackingNumber) && (
									<p className="order-form-note">Leave unknown totals or tracking numbers blank.</p>
								)}
							</>
						) : (
							<p className="order-form-note">
								New orders start as pending. An order number and tracking number are assigned when you
								save.
							</p>
						)}
					</section>
				</div>
			</fieldset>
			{error && (
				<p className="form-error order-form-error" role="alert" ref={errorRef} tabIndex={-1}>
					{error}
				</p>
			)}
			<div className="order-form-actions">
				<button type="button" className="button" disabled={submitting} onClick={onCancel}>
					Cancel
				</button>
				<button type="submit" className="button button-primary" disabled={submitting}>
					{submitting ? 'Saving…' : order ? 'Save changes' : 'Create order'}
				</button>
			</div>
		</form>
	)
}
