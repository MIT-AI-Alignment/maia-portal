// The MAIA phone app (maia-mobile, Capacitor) shows this portal in a native shell and puts `window.Capacitor`
// on the page, with the shell's plugins under `Capacitor.Plugins`. Everything here does nothing in a browser.
// What the app adds: a tap felt on check-in, Google sign-in in the system browser (Google refuses sign-in
// inside an app's web view) and push notifications for what Atlas would otherwise only send on Slack.

type Listener = { remove: () => Promise<void> };
type Plugins = {
	App?: { addListener: (event: 'appUrlOpen', run: (event: { url: string }) => void) => Promise<Listener> };
	Browser?: { open: (options: { url: string; presentationStyle?: string }) => Promise<void>; close: () => Promise<void> };
	SystemBars?: { setStyle: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void> };
	Haptics?: { impact: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>; notification: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>; selectionStart: () => Promise<void>; selectionChanged: () => Promise<void>; selectionEnd: () => Promise<void> };
	SplashScreen?: { hide: (options?: { fadeOutDuration?: number }) => Promise<void> };
	PushNotifications?: {
		checkPermissions: () => Promise<{ receive: string }>;
		requestPermissions: () => Promise<{ receive: string }>;
		register: () => Promise<void>;
		addListener: (event: string, run: (value: never) => void) => Promise<Listener>;
	};
};
type Bridge = { isNativePlatform: () => boolean; getPlatform: () => 'ios' | 'android' | 'web'; Plugins: Plugins };

/** The URL scheme the app answers to, set in the app's Info.plist and AndroidManifest.xml. */
export const APP_SCHEME = 'org.mitaialignment.portal';

function bridge(): Bridge | null {
	const capacitor = typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Bridge }).Capacitor;
	return capacitor?.isNativePlatform?.() ? capacitor : null;
}

/** Whether the portal is open inside the MAIA app. */
export const inApp = () => !!bridge();

/** Which phone the app is on, or `web` in a browser. */
export const platform = () => bridge()?.getPlatform() ?? 'web';

/** A short tap felt in the hand: someone was checked in (`ok`), or a scan needs a look (`warn`). */
export function feel(kind: 'ok' | 'warn' = 'ok') {
	const haptics = bridge()?.Plugins.Haptics;
	if (haptics) return void haptics.notification({ type: kind === 'ok' ? 'SUCCESS' : 'WARNING' }).catch(() => {});
	if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(kind === 'ok' ? 40 : [30, 60, 30]);
}

/** The lightest tick, as when a phone's own tab bar or picker changes: switching tabs, a pull that will refresh. */
export function tick() {
	const haptics = bridge()?.Plugins.Haptics;
	if (!haptics) return;
	// selectionChanged only plays between selectionStart and selectionEnd on iPhone.
	haptics.selectionStart().then(() => haptics.selectionChanged()).then(() => haptics.selectionEnd()).catch(() => {});
}

/** The app keeps its splash up until the portal has drawn its first screen, so there is no blank moment between. */
export function ready() {
	bridge()?.Plugins.SplashScreen?.hide({ fadeOutDuration: 200 }).catch(() => {});
}

/** Google sign-in from the app: opens in the system browser, which comes back to the app with a one-time link. */
export async function googleInApp(): Promise<boolean> {
	const browser = bridge()?.Plugins.Browser;
	if (!browser) return false;
	await browser.open({ url: `${location.origin}/portal/auth/google?app=1`, presentationStyle: 'popover' });
	return true;
}

let started = false;

/** Called once when the portal loads: marks the page as in the app and listens for the app being opened by a link. */
export function startApp() {
	const capacitor = bridge();
	if (!capacitor || started) return;
	started = true;
	document.documentElement.classList.add('p-app', `p-app-${capacitor.getPlatform()}`);
	// Lets the page reach under the status bar and notch; portal.css pads the top bar by the safe area.
	const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
	// No pinch or double-tap zoom, as in any app, and no zooming in on a text box as it takes the cursor.
	if (viewport && !viewport.content.includes('viewport-fit')) viewport.content += ', viewport-fit=cover, maximum-scale=1, user-scalable=no';

	// Where the page runs edge to edge under the phone's status bar, its icons are light on the dark theme and dark on
	// the light. Older Android WebViews keep the page below the bar instead (no safe area inset): there the bar shows
	// the app's own background, which follows the phone's light or dark setting, and so does the style.
	const paintBars = () => {
		const probe = document.createElement('div');
		probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';
		document.body.append(probe);
		const underBar = parseFloat(getComputedStyle(probe).paddingTop) > 0 || capacitor.getPlatform() === 'ios';
		probe.remove();
		const dark = document.documentElement.classList.contains('dark');
		capacitor.Plugins.SystemBars?.setStyle({ style: underBar ? (dark ? 'DARK' : 'LIGHT') : 'DEFAULT' }).catch(() => {});
	};
	paintBars();
	setTimeout(paintBars, 800);
	new MutationObserver(paintBars).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

	// Back from Google in the system browser: org.mitaialignment.portal://signin?token=… (or ?problem=…).
	capacitor.Plugins.App?.addListener('appUrlOpen', ({ url }) => {
		let link: URL;
		try {
			link = new URL(url);
		} catch {
			return;
		}
		if (link.protocol !== `${APP_SCHEME}:`) return;
		capacitor.Plugins.Browser?.close().catch(() => {});
		const token = link.searchParams.get('token');
		const problem = link.searchParams.get('problem');
		if (token) location.href = `/portal/auth/link?token=${encodeURIComponent(token)}`;
		else if (problem) location.href = `/portal/login/?problem=${encodeURIComponent(problem)}`;
	});
}

let offered = false;

/** Once signed in: asks once for permission to send notifications, then tells the portal where to send them. */
export async function offerPush() {
	const capacitor = bridge();
	const push = capacitor?.Plugins.PushNotifications;
	if (!capacitor || !push || offered) return;
	offered = true;
	try {
		let { receive } = await push.checkPermissions();
		if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await push.requestPermissions());
		if (receive !== 'granted') return;
		await push.addListener('registration', ((token: { value: string }) => {
			void fetch('/portal/api/device', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ platform: capacitor.getPlatform(), token: token.value })
			}).catch(() => {});
		}) as never);
		// Tapping a notification opens the page it is about.
		await push.addListener('pushNotificationActionPerformed', ((action: { notification: { data?: { href?: string } } }) => {
			const href = action.notification.data?.href;
			if (href && href.startsWith('/portal/')) location.href = href;
		}) as never);
		await push.register();
	} catch (problem) {
		// Push not set up in this build (no Firebase file on Android, or no push key on iOS): the portal works without it.
		console.warn('Push notifications unavailable', problem);
	}
}
