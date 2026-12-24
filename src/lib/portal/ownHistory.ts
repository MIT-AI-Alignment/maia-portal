// The signed-in person's own events and programs from MAIA People (api/history). Asked for when Account opens, so that
// History has it by the time it is clicked, and kept for the browser session, so that opening it again shows it at once
// while a fresh answer is read.
import { writable } from 'svelte/store';
import type { OwnPast } from './ownPast';

export const ownHistory = writable<{ past: OwnPast; reading: boolean; failed: boolean }>({ past: { lines: [], days: [] }, reading: false, failed: false });

const keyOf = (personId: string) => `maia-portal:own-history:${personId}`;
function kept(personId: string): OwnPast | undefined {
	try {
		return JSON.parse(sessionStorage.getItem(keyOf(personId)) ?? 'null') ?? undefined;
	} catch {
		return undefined;
	}
}

export async function readOwnHistory(personId: string) {
	const copy = kept(personId);
	ownHistory.set({ past: copy ?? { lines: [], days: [] }, reading: !copy, failed: false });
	const response = await fetch('/portal/api/history/').catch(() => null);
	const body = response?.ok ? ((await response.json().catch(() => null)) as (OwnPast & { whole: boolean }) | null) : null;
	ownHistory.set({ past: body && (body.whole || !copy) ? body : copy ?? { lines: [], days: [] }, reading: false, failed: !body?.whole });
	if (!body?.whole) return;
	try {
		sessionStorage.setItem(keyOf(personId), JSON.stringify({ lines: body.lines, days: body.days }));
	} catch {
		// Without storage it is read each time.
	}
}
