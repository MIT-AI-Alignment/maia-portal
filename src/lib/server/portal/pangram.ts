// Runs each membership application's written answers through Pangram, which estimates
// how much of a text is AI-written. Each undecided application is checked once, a few per visit,
// in the background. Without PANGRAM_API_KEY nothing is sent anywhere. Each check is billed
// to the Pangram account (about $0.45 in November 2026); a 402 means it is out of credit.
//   PANGRAM_API_KEY   from pangram.com
//   PANGRAM_CHECKS    how many checks the server may make each time it starts; unset or 0 means none
//   PANGRAM_MODEL     optional; a model the key is entitled to (GET /models)
import { env } from '$env/dynamic/private';
import { essay, essayParts } from '$lib/portal/memberApps';
import type { MembershipApplication } from '$lib/portal/model';
import { load, save, sql, transact } from './db';
import { waitUntil } from './later';

const API = 'https://text.external-api.pangram.com';
const EVERY = 10 * 60 * 1000;
// What is left of PANGRAM_CHECKS since the server started, so a visit can never spend more than was allowed.
let left: number | undefined;
let last = 0;
let running = false;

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

async function detect(application: MembershipApplication): Promise<NonNullable<MembershipApplication['ai']>> {
	const text = essay(application);
	const headers = { 'x-api-key': env.PANGRAM_API_KEY!, 'content-type': 'application/json' };
	const sent = await fetch(`${API}/task`, { method: 'POST', headers, body: JSON.stringify({ text, model: env.PANGRAM_MODEL || 'default' }), signal: AbortSignal.timeout(15000) });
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

export function checkApplications(): void {
	left ??= Math.max(0, Number(env.PANGRAM_CHECKS) || 0);
	if (!env.PANGRAM_API_KEY || !left || running || Date.now() - last < EVERY) return;
	last = Date.now();
	running = true;
	// Carries on after the page is sent; waitUntil keeps the function alive for it on Vercel.
	waitUntil((async () => {
		try {
			const d = await load(sql());
			// Only applications still to be decided: each check costs money, and a decided one no longer needs it.
			// One checked before the flagged stretches were kept is checked once more to get them.
			// Newest first, the order the list shows them in.
			const waiting = d.membership.filter(m => m.status === 'pending' && !m.ai?.marks && essay(m)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, left);
			for (const application of waiting) {
				if (!left) break;
				left -= 1;
				const ai = await detect(application);
				await transact(async (tx, now) => {
					await save(tx, now, { ...now, membership: now.membership.map(m => (m.id === application.id ? { ...m, ai } : m)) });
				});
			}
		} catch (error) {
			console.error('Pangram check failed', error);
		} finally {
			running = false;
		}
	})());
}
