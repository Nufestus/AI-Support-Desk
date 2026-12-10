import Brand from '@/components/brand'
import AuthForm from '@/components/auth-form'

export default function LoginPage() {
	return (
		<div className="registration-page min-h-screen bg-[#f8fafc] text-[#0f172a]">
			<header className="flex items-center px-4 py-4 md:px-[7.5%] md:py-[22px]">
				<Brand />
			</header>

			<main className="flex min-h-[calc(100svh-64px)] items-center justify-center px-4 py-6 md:min-h-[760px] md:px-5">
				<AuthForm mode="login" />
			</main>
		</div>
	)
}
