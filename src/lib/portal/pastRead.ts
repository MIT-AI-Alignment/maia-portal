// Applicants' history with MAIA as MAIA People holds it now, read once per application while the page is open.
// Shared by the panel behind an applicant's name and the application itself, so both say the same.
import { writable } from 'svelte/store';
import type { PastLine } from './applicantPast';

export type PastRead = { state: 'reading' | 'done' | 'failed'; past?: PastLine[] };
export const pastRead = writable<Record<string, PastRead>>({});
const asked = new Set<string>();

export async function readPast(application: string) {
	if (asked.has(application)) return;
	asked.add(application);
	const put = (read: PastRead) => pastRead.update(all => ({ ...all, [application]: read }));
	put({ state: 'reading' });
	const response = await fetch(`/portal/api/applicant/${encodeURIComponent(application)}`).catch(() => null);
	const body = response?.ok ? ((await response.json().catch(() => null)) as { past: PastLine[] | null } | null) : null;
	// 404 is an example applicant, who has nothing in MAIA People. After a failure the next click tries again.
	if (body || response?.status === 404) return put({ state: 'done', past: body?.past ?? undefined });
	asked.delete(application);
	put({ state: 'failed' });
}
