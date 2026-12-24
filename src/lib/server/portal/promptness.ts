// Everyone's promptness (portal/promptness.ts), from what was asked of them and the days they shared being away. For exec only.
import { sql } from './db.ts';
import { promptness, scored, type Ask, type Away, type Promptness } from '../../portal/promptness.ts';
import { isExample, type Database } from '../../portal/model.ts';

const add = <T>(map: Map<string, T[]>, id: string, item: T) => map.set(id, [...(map.get(id) ?? []), item]);

/** By person id, for the organizers and exec with something judged this term. */
export async function scores(d: Database, now = new Date()): Promise<Record<string, Promptness>> {
	const [rows, notes] = await Promise.all([
		sql()<{ person_id: string; ask: string; asked_at: Date; answered_at: Date | null; lapsed_at: Date | null; excused_by: string | null }[]>`
			select person_id, ask, asked_at, answered_at, lapsed_at, excused_by from portal.atlas_asks where asked_at > now() - interval '190 days'`,
		sql()<{ person_id: string; from: string; until: string }[]>`
			select person_id, away_from::text as from, until::text from portal.atlas_notes where shared and away_from is not null and until is not null`
	]);
	const asks = new Map<string, Ask[]>(), away = new Map<string, Away[]>();
	for (const row of rows) add(asks, row.person_id, {
		ask: row.ask, askedAt: row.asked_at.toISOString(), answeredAt: row.answered_at?.toISOString(), lapsedAt: row.lapsed_at?.toISOString(), excusedBy: row.excused_by ?? undefined
	});
	for (const { person_id, from, until } of notes) add(away, person_id, { from, until });
	return Object.fromEntries(d.people.filter(p => scored(p) && !isExample(p.id) && asks.has(p.id))
		.map(p => [p.id, promptness(d, asks.get(p.id)!, away.get(p.id), now)] as const).filter(([, one]) => one.asks.length));
}

/** Excuses one thing asked of someone, or counts it again. False when there is no such ask. */
export async function excuse(by: string, personId: string, ask: string, askedAt: string, excused: boolean): Promise<boolean> {
	// The database keeps the time finer than the page was given.
	const changed = await sql()`
		update portal.atlas_asks set excused_at = ${excused ? new Date() : null}, excused_by = ${excused ? by : null}
		where person_id = ${personId} and ask = ${ask} and date_trunc('milliseconds', asked_at) = ${new Date(askedAt)}`;
	return changed.count > 0;
}
