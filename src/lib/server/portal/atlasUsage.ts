// Keeps what each message to Atlas cost (portal.atlas_usage), for Admin > Atlas. The sums are in lib/portal/atlasUsage.ts.
import { sql } from './db.ts';
import type { Usage } from '../../portal/atlasUsage.ts';

/** Notes one message. A failure is only logged: it must never get in the way of an answer. */
export async function noteUsage(row: Omit<Usage, 'id' | 'at'> & { model: string }) {
	await sql()`
		insert into portal.atlas_usage (person_id, place, prompt, outcome, model, calls, input, written, read, output, cost)
		values (${row.personId ?? null}, ${row.place}, ${row.prompt ?? null}, ${row.outcome}, ${row.model}, ${row.calls}, ${row.input}, ${row.written}, ${row.read}, ${row.output}, ${row.cost})`
		.catch(problem => console.error('What a message to Atlas cost could not be saved', problem));
}

/** Everything since then, newest first. */
export async function usageSince(since: Date): Promise<Usage[]> {
	const rows = await sql()<{ id: string; at: Date; person_id: string | null; place: string; prompt: string | null; outcome: Usage['outcome']; calls: number; input: number; written: number; read: number; output: number; cost: string }[]>`
		select id::text, at, person_id, place, prompt, outcome, calls, input, written, read, output, cost from portal.atlas_usage where at >= ${since} order by at desc, id desc`;
	return rows.map(({ person_id, at, prompt, cost, ...row }) => ({ ...row, at: at.toISOString(), personId: person_id ?? undefined, prompt: prompt ?? undefined, cost: Number(cost) }));
}
