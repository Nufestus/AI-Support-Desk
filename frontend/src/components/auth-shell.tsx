import Brand from './brand'

export default function AuthShell({ children }: { children: React.ReactNode }) {
	return (
		<div className="auth-page">
			<header className="auth-header workspace-width">
				<Brand />
			</header>
			<main id="main" className="auth-layout workspace-width">
				<aside className="auth-introduction" aria-label="About Relay">
					<div>
						<p className="auth-intro-title">
							Orders &amp;
							<br />
							support.
						</p>
					</div>
					<dl className="auth-features">
						<div>
							<dt>Order details</dt>
							<dd>Items, status, and tracking information.</dd>
						</div>
						<div>
							<dt>Saved conversations</dt>
							<dd>Continue where you left off.</dd>
						</div>
					</dl>
				</aside>
				{children}
			</main>
		</div>
	)
}
