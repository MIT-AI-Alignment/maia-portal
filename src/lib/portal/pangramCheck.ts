// One Pangram check: an application's written answers in, how much reads as AI-written out. Shared by the
// server's background checks (server/portal/pangram.ts) and scripts/portal-pangram.mjs, so both read the
// same answers the same way and their results compare.
import { essay, essayParts } from './memberApps.ts';
import type { MembershipApplication } from './model.ts';

const API = 'https://text.external-api.pangram.com';

type Window = { text: string; label: string; start_index: number; end_index: number };
export type Result = { stage: string; headline?: string; prediction_short?: string; fraction_ai?: number; fraction_ai_assisted?: number; version?: string; text?: string; windows?: Window[] };

/** Where each character of Pangram's copy of the text sits in the text that was sent. Pangram tidies the
 * text before reading it (it drops blank lines and stray spaces), and its windows count characters in its
 * own copy, so the two are walked side by side. */
function placed(sent: string, returned: string): number[] {
	const at: number[] = [];
	let j = 0;
	for (let i = 0; i < returned.length; i++) {
		while (j < sent.length && sent[j] !== returned[i] && /\s/.test(sent[j])) j++;
		// White space Pangram put in, which the sent text lacks, stays where it is.
		if (j < sent.length && sent[j] !== returned[i] && /\s/.test(returned[i])) { at.push(j); continue; }
		at.push(Math.min(j, sent.length));
		j++;
	}
	at.push(Math.min(j, sent.length));
	return at;
}

/** Pangram's flagged windows as stretches of the application's own answers. */
export function marks(application: MembershipApplication, text: string, result: Result): NonNullable<NonNullable<MembershipApplication['ai']>['marks']> {
	const parts = essayParts(application);
	const at = result.text === undefined || result.text === text ? null : placed(text, result.text);
	return (result.windows ?? []).flatMap(window => {
		const k = /assisted/i.test(window.label) ? 'assisted' as const : /ai/i.test(window.label) ? 'ai' as const : null;
		if (!k) return [];
		const from = at ? at[window.start_index] ?? text.length : window.start_index;
		const to = at ? at[window.end_index] ?? text.length : window.end_index;
		return parts.flatMap(part => {
			const s = Math.max(from, part.start) - part.start;
			const e = Math.min(to, part.start + part.text.length) - part.start;
			return e > s ? [{ a: part.index, s, e, k }] : [];
		});
	});
}

/** The applications to check now, newest first: undecided, received in the last 30 days, never checked, with
 * enough written to judge, and no more than the day's allowance has left. A result's date is the day it was
 * checked, so the results dated today are what the day has spent. */
export function due(membership: MembershipApplication[], now: Date, perDay: number): MembershipApplication[] {
	const today = now.toISOString().slice(0, 10);
	const since = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
	const left = perDay - membership.filter(m => m.ai?.at === today).length;
	return membership.filter(m => m.status === 'pending' && !m.ai && m.at >= since && essay(m)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, Math.max(0, left));
}

/** One check of one application's written answers. Each call is billed. */
export async function detect(application: MembershipApplication, key: string, model?: string): Promise<NonNullable<MembershipApplication['ai']>> {
	const text = essay(application);
	const headers = { 'x-api-key': key, 'content-type': 'application/json' };
	const sent = await fetch(`${API}/task`, { method: 'POST', headers, body: JSON.stringify({ text, model: model || 'default' }), signal: AbortSignal.timeout(15000) });
	if (!sent.ok) throw new Error(`Pangram responded ${sent.status}`);
	const { task_id } = (await sent.json()) as { task_id: string };
	for (let tries = 0; tries < 30; tries++) {
		await new Promise(resolve => setTimeout(resolve, 1500));
		const polled = await fetch(`${API}/task/${task_id}`, { headers, signal: AbortSignal.timeout(15000) });
		if (!polled.ok) throw new Error(`Pangram responded ${polled.status}`);
		const result = (await polled.json()) as Result;
		if (result.stage === 'STAGE_FAILED') throw new Error(`Pangram could not read the text: ${result.headline ?? ''}`);
		if (result.stage === 'STAGE_SUCCESS') {
			return {
				ai: result.fraction_ai ?? 0, assisted: result.fraction_ai_assisted ?? 0,
				label: result.headline || result.prediction_short || '', version: result.version, at: new Date().toISOString().slice(0, 10),
				marks: marks(application, text, result), task: task_id
			};
		}
	}
	throw new Error('Pangram took too long');
}
