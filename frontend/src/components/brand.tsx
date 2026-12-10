import Image from 'next/image'
import Link from 'next/link'

export default function Brand() {
	return (
		<Link href="/" aria-label="Relay home" className="inline-flex items-center gap-[9px]">
			<span className="flex size-8 items-center justify-center rounded-lg bg-[#3b82f6]">
				<Image src="/design/parcel.svg" width={19} height={19} alt="" />
			</span>

			<span className="text-[19px] leading-[25px] font-bold text-[#0f172a]">Relay</span>
		</Link>
	)
}
