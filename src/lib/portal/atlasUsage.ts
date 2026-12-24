// What Atlas costs: the price of each call to Claude, whose words exec may read, and the sums Admin > Atlas shows.
// server/portal/atlasUsage.ts keeps one row per Slack message Atlas sent to Claude.
import type { Channel, Scope } from './askAtlas.ts';
import { dayKey } from './format.ts';

/** US dollars per million tokens (platform.claude.com/docs/en/about-claude/pricing). Change them here when the model changes. */
export const PRICES = { 'claude-opus-5-6': { input: 4, written: 8, written5m: 5, read: 0.2, output: 20 } } as const;
export type Model = keyof typeof PRICES;

/** The part of the API's usage that is billed. */
export type Billed = {
	input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
	cache_creation?: { ephemeral_5m_input_tokens: number; ephemeral_1h_input_tokens: number } | null;
};
export type Tokens = { calls: number; input: number; written: number; read: number; output: number; cost: number };

/** Adds up the calls made for one message. */
export function tally(model: Model, calls: Billed[]): Tokens {
	const price = PRICES[model];
	const sum: Tokens = { calls: calls.length, input: 0, written: 0, read: 0, output: 0, cost: 0 };
	for (const one of calls) {
		const written = one.cache_creation_input_tokens ?? 0, read = one.cache_read_input_tokens ?? 0;
		// Without the split, count it as kept for an hour, which is what Atlas asks for.
		const short = one.cache_creation?.ephemeral_5m_input_tokens ?? 0;
		sum.input += one.input_tokens;
		sum.written += written;
		sum.read += read;
		sum.output += one.output_tokens;
		sum.cost += (one.input_tokens * price.input + (written - short) * price.written + short * price.written5m + read * price.read + one.output_tokens * price.output) / 1e6;
	}
	return sum;
}

/** `left`: a message in #exec-atlas or a thread that Atlas read and saw was not for it. */
export type Outcome = 'answered' | 'reacted' | 'left' | 'failed';
export type Usage = Tokens & { id: string; at: string; personId?: string; place: string; prompt?: string; outcome: Outcome };

const LONGEST = 2000;
/** The words to keep, where every exec could read them in Slack anyway: a public channel or one of exec's. Nothing
 * from a direct message, another private channel, a channel Slack will not describe, or talk that was not meant for Atlas. */
export function kept(text: string, channel: Channel, scope: Scope, outcome: Outcome): string | undefined {
	if (channel.dm || !channel.name || outcome === 'left' || (channel.private && scope.kind !== 'exec')) return;
	return text.trim().slice(0, LONGEST) || undefined;
}
export const DM = 'Direct message';
export const placeOf = (channel: Channel, scope: Scope) => (channel.dm ? DM : !channel.name || (channel.private && scope.kind !== 'exec') ? 'Private channel' : `#${channel.name}`);

/** Slack's markup as it reads in Slack: people and channels by name, links by their words. */
export async function plainWords(text: string, nameOf: (user: string) => Promise<string>): Promise<string> {
	const users = [...new Set([...text.matchAll(/<@(\w+)(?:\|[^>]*)?>/g)].map(found => found[1]))];
	const names = new Map(await Promise.all(users.map(async user => [user, await nameOf(user)] as const)));
	return text.replace(/<@(\w+)(?:\|[^>]*)?>/g, (_, user) => `@${names.get(user)}`)
		.replace(/<#\w+\|([^>]+)>/g, '#$1').replace(/<(?:mailto:)?[^|>]+\|([^>]+)>/g, '$1').replace(/<((?:https?|mailto):[^>]+)>/g, '$1')
		.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export type Sum = { prompts: number; cost: number; average: number };
const sum = (rows: Usage[]): Sum => {
	const cost = rows.reduce((n, row) => n + row.cost, 0);
	return { prompts: rows.length, cost, average: rows.length ? cost / rows.length : 0 };
};
/** Messages meant for Atlas, those it only read, and both together. The average is over the first. */
export function totals(rows: Usage[]) {
	const asked = sum(rows.filter(row => row.outcome !== 'left')), left = sum(rows.filter(row => row.outcome === 'left'));
	return { asked, left, cost: asked.cost + left.cost };
}
/** Each person's prompts, the most spent on first. */
export function byPerson(rows: Usage[]): ({ personId?: string } & Sum)[] {
	const people = new Map<string | undefined, Usage[]>();
	for (const row of rows) if (row.outcome !== 'left') people.set(row.personId, [...(people.get(row.personId) ?? []), row]);
	return [...people].map(([personId, own]) => ({ personId, ...sum(own) })).sort((a, b) => b.cost - a.cost);
}
/** The last `days` days in Boston, oldest first, each with what was spent and how many asked. */
export function byDay(rows: Usage[], days: number, now = new Date()): { day: string; cost: number; prompts: number }[] {
	const [year, month, date] = dayKey(now).split('-').map(Number);
	const out = Array.from({ length: days }, (_, i) => ({ day: new Date(Date.UTC(year, month - 1, date - (days - 1 - i))).toISOString().slice(0, 10), cost: 0, prompts: 0 }));
	const found = new Map(out.map(one => [one.day, one]));
	for (const row of rows) {
		const one = found.get(dayKey(row.at));
		if (!one) continue;
		one.cost += row.cost;
		if (row.outcome !== 'left') one.prompts += 1;
	}
	return out;
}

/** Cents with a decimal below a dollar, where most prompts are: 4.2¢, $1.30. */
export const spent = (dollars: number) => (dollars > 0 && dollars < 0.9995 ? `${(dollars * 100).toFixed(dollars < 0.0995 ? 1 : 0)}¢` : `$${dollars.toFixed(2)}`);

/** Made-up rows for the example accounts and for a portal with no server. */
export function examples(now = new Date()): Usage[] {
	const ask = (hours: number, personId: string, place: string, prompt: string | undefined, outcome: Outcome, calls: [number, number, number, number, number]): Usage => {
		const [count, input, written, read, output] = calls;
		const { cost } = tally('claude-opus-5-6', [{ input_tokens: input, cache_creation_input_tokens: written, cache_read_input_tokens: read, output_tokens: output }]);
		return { id: `example-${hours}`, at: new Date(now.getTime() - hours * 36e5).toISOString(), personId, place, prompt, outcome, calls: count, input, written, read, output, cost };
	};
	return [
		ask(1, 'mokafor', '#exec-atlas', 'Which cohorts had fewer than half their fellows last week?', 'answered', [3, 9200, 0, 78000, 520]),
		ask(2, 'mokafor', '#exec-atlas', undefined, 'left', [1, 2100, 0, 26000, 40]),
		ask(5, 'praman', DM, undefined, 'answered', [2, 4100, 26000, 26000, 310]),
		ask(26, 'praman', '#exec-atlas', 'Graph applications by week this term, and say which week was the busiest. Then list anyone who applied twice.', 'answered', [5, 21000, 0, 130000, 1450]),
		ask(29, 'mokafor', '#team-events', 'When is the next member dinner?', 'answered', [2, 3300, 26000, 26000, 120]),
		ask(74, 'mokafor', '#exec-atlas', 'Thanks, that was perfect', 'reacted', [1, 2600, 26000, 0, 45]),
		ask(75, 'praman', DM, undefined, 'answered', [4, 15200, 0, 104000, 800]),
		ask(150, 'mokafor', DM, undefined, 'failed', [1, 2400, 26000, 0, 60]),
		ask(220, 'praman', '#exec-atlas', 'Who has not logged hours on Speaker events this month?', 'answered', [3, 8700, 0, 78000, 430])
	];
}
