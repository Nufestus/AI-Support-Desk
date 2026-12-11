import OrderDetails from '@/components/order-details'

export const instant = false

export default async function OrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
	const { orderNumber } = await params

	return <OrderDetails key={orderNumber} orderNumber={orderNumber} />
}
