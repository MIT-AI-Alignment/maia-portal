// Forecasting rounds: a set of questions everyone answers in full by one day, scored in points on one board.
// Questions are yes or no, a number or a date. Those members ask themselves (no `round`) keep their own
// board in brier.ts. A round's questions are rows of portal.questions, put there by scripts/portal-round.mjs.
import { shortDay } from './format.ts';
import { QUESTIONS } from './rounds/welcome-2027.ts';
import { scoreChance, scoreRange } from './scoring.ts';
import type { Ask, Database, Forecast, Person, Question } from './model.ts';

/** `by` is who picked the questions: their id in the portal, and their name for where that id is not on the roster.
 * `until` is what people are told in place of the day it closes. */
export type Round = { id: string; name: string; closes: string; until?: string; by?: { id: string; name: string } };
/** Newest first. Rows of a round that is not listed here (the first draft, '2027') stay in the database and show nowhere. */
export const ROUNDS: Round[] = [{ id: 'welcome-2027', name: 'Welcome to 2027', closes: '2027-01-15T23:59:00-05:00', until: 'sometime in January (TBA)', by: { id: 'djzhang', name: 'David Zhang' } }];

/** When a round that is still open closes, in words that follow "closes". */
export const closing = (round: Round) => round.until ?? shortDay(round.closes);

export const settled = (q: Question) => q.outcome !== undefined || q.answer !== undefined;
/** The questions members ask one at a time, outside any round. */
export const loose = (questions: Question[]) => questions.filter(q => !q.round);
const ORDER = new Map(QUESTIONS.map((q, i) => [q.id, i]));
/** A round's questions in the order its file has them. The database keeps the order they were added in. */
export const inRound = (questions: Question[], round: string) => questions.filter(q => q.round === round).sort((a, b) => (ORDER.get(a.id) ?? 0) - (ORDER.get(b.id) ?? 0));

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

// The rules are in scoring.ts: 0 for the default, at most 10 a question, and below 0 for being surer than it turned out.
export function points(q: Question, f: Pick<Forecast, 'p' | 'low' | 'high'>): number {
	if (!q.ask) return scoreChance(f.p, !!q.outcome);
	const [low, best, high] = [f.low ?? f.p, f.p, f.high ?? f.p].map(value => placeOf(q.ask, value));
	return scoreRange(low, best, high, placeOf(q.ask, q.answer!));
}

// --- The board -------------------------------------------------------------------

export type Place = { personId: string; rank: number; points: number };

/** Everyone who has answered any of the round's questions. */
export function forecasters(round: string, questions: Question[], forecasts: Forecast[]): string[] {
	const ids = new Set(inRound(questions, round).map(q => q.id));
	return [...new Set(forecasts.filter(f => ids.has(f.questionId)).map(f => f.personId))];
}

/** Who answered every question of the round. Only they are ranked, so everyone on the board faced the same questions. */
export function entrants(round: string, questions: Question[], forecasts: Forecast[]): string[] {
	const ids = new Set(inRound(questions, round).map(q => q.id));
	const answered = new Map<string, number>();
	for (const f of forecasts) if (ids.has(f.questionId)) answered.set(f.personId, (answered.get(f.personId) ?? 0) + 1);
	return ids.size ? [...answered].filter(([, count]) => count === ids.size).map(([id]) => id) : [];
}

/** What each person who answered everything scored in all, once every question has its answer. Points on one question would give
 * away what someone said on it, and so would a total that grew one question at a time. */
function totals(round: string, questions: Question[], forecasts: Forecast[]): Map<string, number> {
	const asked = inRound(questions, round);
	if (!asked.length || !asked.every(settled)) return new Map();
	const given = new Map(forecasts.map(f => [`${f.questionId} ${f.personId}`, f]));
	return new Map(entrants(round, questions, forecasts).map(id => {
		const rows = asked.map(q => given.get(`${q.id} ${id}`)!);
		const sum = rows[0].total ?? rows.reduce((all, f, i) => all + points(asked[i], f), 0);
		return [id, Math.round(sum * 10) / 10];
	}));
}

/** The leaderboard. Empty until every question has its answer. */
export function roundBoard(round: string, questions: Question[], forecasts: Forecast[]): Place[] {
	const all = [...totals(round, questions, forecasts)];
	// People level to a tenth of a point share a place.
	return all.map(([personId, points]) => ({ personId, points, rank: 1 + all.filter(([, other]) => other > points).length })).sort((a, b) => a.rank - b.rank);
}

/** How far someone is with a round that is still open. Nothing once it has closed. */
export function progress(d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, round: Round, now = new Date()): { done: number; total: number } | undefined {
	const ids = new Set(inRound(d.questions, round.id).map(q => q.id));
	if (!ids.size || Date.parse(round.closes) < now.getTime()) return;
	return { done: d.forecasts.filter(f => f.personId === person.id && ids.has(f.questionId)).length, total: ids.size };
}

/** The one line a round takes on Home until every question is answered, in place of one for each. */
export function roundsDue(d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, now = new Date()): { at: string; text: string; note: string; href: string; action: string }[] {
	return ROUNDS.flatMap(round => {
		const far = progress(d, person, round, now);
		if (!far || far.done >= far.total) return [];
		// With no day given out it has none on Home either, and waits at Now.
		return [{ at: round.until ? '' : round.closes, text: `${round.name}: ${far.done} of ${far.total} answered`, note: `Closes ${closing(round)}`, href: `/portal/forum/?tab=forecasts&set=${round.id}`, action: 'Forecast' }];
	});
}

/** Nobody is ever sent what someone else said, only that they answered and, once every question has its answer, their total.
 * `me` is empty for someone looking through another person's account, who is not sent that person's answers either. */
export function sealed(questions: Question[], forecasts: Forecast[], me: string): Forecast[] {
	const roundOf = new Map(questions.map(q => [q.id, q.round]));
	const scores = new Map([...new Set(questions.flatMap(q => q.round ?? []))].map(round => [round, totals(round, questions, forecasts)]));
	return forecasts.map(f => {
		if (f.personId === me) return f;
		const total = scores.get(roundOf.get(f.questionId) ?? '')?.get(f.personId);
		return { questionId: f.questionId, personId: f.personId, p: 0, at: '', sealed: true, ...(total === undefined ? {} : { total }) };
	});
}
