// One Pangram check: an application's written answers in, how much reads as AI-written out. Shared by the
// server's background checks (server/portal/pangram.ts) and scripts/portal-pangram.mjs, so both read the
// same answers the same way and their results compare.
import { essay, essayParts } from './memberApps.ts';
import type { MembershipApplication } from './model.ts';

const API = 'https://text.external-api.pangram.com';

type Window = { text: string; label: string; start_index: number; end_index: number };
type Result = { stage: string; headline?: string; prediction_short?: string; fraction_ai?: number; fraction_ai_assisted?: number; version?: string; text?: string; windows?: Window[] };

/** Pangram's flagged windows as stretches of the application's own answers. */
function marks(application: MembershipApplication, text: string, result: Result): NonNullable<NonNullable<MembershipApplication['ai']>['marks']> {
	const parts = essayParts(application);
	let cursor = 0;
	return (result.windows ?? []).flatMap(window => {
		const k = /assisted/i.test(window.label) ? 'assisted' as const : /ai/i.test(window.label) ? 'ai' as const : null;
		// Offsets refer to Pangram's copy of the text; when it tidied the text, find the window's words instead.
		const from = result.text === text ? window.start_index : text.indexOf(window.text, cursor);
		if (from < 0) return [];
		const to = result.text === text ? window.end_index : from + window.text.length;
		cursor = to;
		if (!k) return [];
		return parts.flatMap(part => {
			const s = Math.max(from, part.start) - part.start;
			const e = Math.min(to, part.start + part.text.length) - part.start;
			return e > s ? [{ a: part.index, s, e, k }] : [];
		});
	});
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
				marks: marks(application, text, result)
			};
		}
	}
	throw new Error('Pangram took too long');
}
