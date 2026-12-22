// Forecasting rounds: a set of questions everyone answers in full by one day, scored in points on one board.
// Questions are yes or no, a number or a date. Those members ask themselves (no `round`) keep their own
// board in brier.ts. A round's questions are rows of portal.questions, put there by scripts/portal-round.mjs.
import type { Ask, Database, Forecast, Person, Question } from './model.ts';

export type Round = { id: string; name: string; closes: string };
export const ROUNDS: Round[] = [{ id: '2027', name: '2027', closes: '2027-01-07T23:59:00-05:00' }];

export const settled = (q: Question) => q.outcome !== undefined || q.answer !== undefined;
/** The questions members ask one at a time, outside any round. */
export const loose = (questions: Question[]) => questions.filter(q => !q.round);
export const inRound = (questions: Question[], round: string) => questions.filter(q => q.round === round);

// --- Values ----------------------------------------------------------------------

const DAY = 864e5;
/** Dates are kept as days since 1970, so they are scored like any number. */
export const dayNumberOf = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY);
export const dayKeyOf = (value: number) => new Date(value * DAY).toISOString().slice(0, 10);

/** Where a value falls between the question's two ends, 0 to 1. Anything past an end counts as that end. */
export function placeOf(ask: Ask | undefined, value: number): number {
	if (!ask) return Math.min(1, Math.max(0, value));
	const scale = (x: number) => (ask.log ? Math.log(x) : x);
	const inside = Math.min(ask.max, Math.max(ask.min, value));
	return (scale(inside) - scale(ask.min)) / (scale(ask.max) - scale(ask.min));
}

/** The value at a place on the scale, rounded to the question's step, or to three figures on a log scale. */
export function valueAt(ask: Ask, place: number): number {
	if (place <= 0) return ask.min;
	if (place >= 1) return ask.max;
	if (!ask.log) {
		const step = ask.step ?? 1;
		return Math.min(ask.max, Number((ask.min + Math.round((place * (ask.max - ask.min)) / step) * step).toFixed(4)));
	}
	const raw = Math.exp(Math.log(ask.min) + place * (Math.log(ask.max) - Math.log(ask.min)));
	return Math.min(ask.max, Math.max(ask.min, Number(raw.toPrecision(raw < 100 ? 2 : 3))));
}

const dates = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "$150 billion", "Apr 12", "40 hours". The top of a scale reads "or more", or its own words ("Not in 2027"). */
export function show(ask: Ask | undefined, value: number, ends = true): string {
	if (!ask) return `${Math.round(value * 100)}%`;
	if (ends && ask.over && value >= ask.max) return ask.over;
	if (ask.kind === 'date') return dates.format(new Date(value * DAY));
	const number = value.toLocaleString('en-US', { maximumFractionDigits: value >= 100 ? 0 : 2 });
	return `${ask.before ?? ''}${number}${ask.after ?? ''}`;
}
export const answerOf = (q: Question) => (q.ask ? (q.answer === undefined ? '' : show(q.ask, q.answer)) : q.outcome ? 'Yes' : 'No');

// --- Points ----------------------------------------------------------------------

// A yes-or-no answer earns 100 × (1 − Brier). A number or date is given as a low, a best guess and a high, meant
// as the 10th, 50th and 90th percentiles, and earns 100 less its quantile loss, a proper score: nobody
// does better by stating a range wider or narrower than they believe. SHARE sets the size of that loss so that
// knowing nothing about an answer (a range spread over the whole scale) averages what a 50% earns, about 75.
const LEVELS = [0.1, 0.5, 0.9];
const SHARE = 1.75;

export function points(q: Question, f: Pick<Forecast, 'p' | 'low' | 'high'>): number {
	if (!q.ask) return 100 * (1 - (f.p - (q.outcome ? 1 : 0)) ** 2);
	const answer = placeOf(q.ask, q.answer!);
	const given = [f.low ?? f.p, f.p, f.high ?? f.p].map(value => placeOf(q.ask, value));
	const loss = given.reduce((sum, guess, i) => sum + (answer >= guess ? LEVELS[i] * (answer - guess) : (1 - LEVELS[i]) * (guess - answer)), 0) * (2 / 3);
	return 100 * Math.max(0, 1 - SHARE * loss);
}

// --- The board -------------------------------------------------------------------

export type Place = { personId: string; rank: number; points: number; /** Points on each of the round's questions, in order. */ each: (number | undefined)[]; /** Before the latest answers came in. */ before: { rank: number; points: number } };

/** Who answered every question of the round. Only they are ranked, so everyone on the board faced the same questions. */
export function entrants(round: string, questions: Question[], forecasts: Forecast[]): string[] {
	const ids = new Set(inRound(questions, round).map(q => q.id));
	const answered = new Map<string, number>();
	for (const f of forecasts) if (ids.has(f.questionId)) answered.set(f.personId, (answered.get(f.personId) ?? 0) + 1);
	return ids.size ? [...answered].filter(([, count]) => count === ids.size).map(([id]) => id) : [];
}

export function roundBoard(round: string, questions: Question[], forecasts: Forecast[]): Place[] {
	const asked = inRound(questions, round);
	const latest = asked.filter(settled).map(q => q.resolvedAt ?? '').sort().at(-1);
	const given = new Map(forecasts.map(f => [`${f.questionId} ${f.personId}`, f]));
	const sum = (list: (number | undefined)[]) => list.reduce<number>((total, value) => total + (value ?? 0), 0);
	const rows = entrants(round, questions, forecasts).map(personId => {
		const each = asked.map(q => (settled(q) ? points(q, given.get(`${q.id} ${personId}`)!) : undefined));
		return { personId, each, points: sum(each), old: sum(each.filter((_, i) => asked[i].resolvedAt !== latest)) };
	});
	// People level to a tenth of a point share a place.
	const rankOf = (value: number, all: number[]) => 1 + all.filter(other => Math.round(other * 10) > Math.round(value * 10)).length;
	const now = rows.map(row => row.points), then = rows.map(row => row.old);
	return rows.map(({ old, ...row }) => ({ ...row, rank: rankOf(row.points, now), before: { rank: rankOf(old, then), points: old } })).sort((a, b) => a.rank - b.rank || b.points - a.points);
}

/** How far someone is with a round that is still open. Nothing once it has closed. */
export function progress(d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, round: Round, now = new Date()): { done: number; total: number } | undefined {
	const ids = new Set(inRound(d.questions, round.id).map(q => q.id));
	if (!ids.size || Date.parse(round.closes) < now.getTime()) return;
	return { done: d.forecasts.filter(f => f.personId === person.id && ids.has(f.questionId)).length, total: ids.size };
}

/** The one line a round takes on Home until every question is answered, in place of one for each. */
export function roundsDue(d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, now = new Date()): { at: string; text: string; href: string; action: string }[] {
	return ROUNDS.flatMap(round => {
		const far = progress(d, person, round, now);
		if (!far || far.done >= far.total) return [];
		return [{ at: round.closes, text: `${round.name} forecasts: ${far.done} of ${far.total} answered`, href: '/portal/forum/?tab=forecasts', action: 'Forecast' }];
	});
}

/** Until a round closes nobody is told what others said, only who has answered what. */
export function sealed(questions: Question[], forecasts: Forecast[], me: string, now = Date.now()): Forecast[] {
	const open = new Set(questions.filter(q => q.round && Date.parse(q.closes) >= now).map(q => q.id));
	return forecasts.map(f => (open.has(f.questionId) && f.personId !== me ? { questionId: f.questionId, personId: f.personId, p: 0, at: '', sealed: true } : f));
}
