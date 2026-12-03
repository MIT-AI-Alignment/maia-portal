// Work that carries on after the page is sent (the Airtable sync, calendar refreshes, AI-writing checks).
// Vercel freezes a function once it has answered unless told what is still running; this tells it.
// Anywhere else there is nothing to tell, and the work simply carries on.
type Context = { waitUntil?: (work: Promise<unknown>) => void };

export function waitUntil(work: Promise<unknown>): void {
	const held = (globalThis as unknown as Record<symbol, { get?: () => Context | undefined } | undefined>)[Symbol.for('@vercel/request-context')];
	held?.get?.()?.waitUntil?.(work);
}
