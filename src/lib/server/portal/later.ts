// Work that carries on after the page is sent (the Airtable sync, calendar refreshes, AI-writing checks).
// Vercel freezes a function once it has answered unless told what is still running; this tells it.
// Anywhere else there is nothing to tell, and the work simply carries on.
type Context = { waitUntil?: (work: Promise<unknown>) => void };

const vercel = () => (globalThis as unknown as Record<symbol, { get?: () => Context | undefined } | undefined>)[Symbol.for('@vercel/request-context')];

/** Whether this is running on Vercel, as opposed to someone's own computer. */
export const onVercel = () => !!vercel();

export function waitUntil(work: Promise<unknown>): void {
	vercel()?.get?.()?.waitUntil?.(work);
}
