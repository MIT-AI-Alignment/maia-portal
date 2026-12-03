// How quickly someone does what the portal asks of them, as one number from 0 to 1 and a word for it.
// It works like a credit score: answering soon builds it, leaving things open wears it down, and letting
// a project go quiet counts against you even once you log. Worked out from what Atlas asked and when the
// thing was done (portal.atlas_asks); shown to the person on their Account page. Nothing acts on it.

export type Ask = { ask: string; askedAt: string; answeredAt?: string; lapsedAt?: string };

/** Answered within this many hours is as good as it gets. */
export const GREAT_HOURS = 8;
/** Past that, an answer is worth less the longer it took: about half after two more days. */
const FADE_HOURS = 72;
/** Reaching ten quiet days on a project is already a miss (log, or mark yourself inactive, before then),
 * so even a prompt answer to that reminder earns only this much. */
const QUIET_PROJECT = 0.6;
/** Fewer asks than this say too little to score. */
export const ENOUGH = 3;
export const STANDINGS = [[0.85, 'Great'], [0.65, 'Good'], [0.4, 'Fair'], [0, 'Slow']] as const;

const hoursBetween = (from: string, to: string | Date) => (new Date(to).getTime() - new Date(from).getTime()) / 36e5;
const quietProject = (ask: Ask) => ask.ask.startsWith('log:');

/** What one ask is worth, 0 to 1; null while it is open and still inside the hours that count as great. */
export function worth(ask: Ask, now = new Date()): number | null {
	if (ask.lapsedAt) return 0;
	const hours = hoursBetween(ask.askedAt, ask.answeredAt ?? now);
	if (!ask.answeredAt && hours <= GREAT_HOURS) return null;
	const prompt = hours <= GREAT_HOURS ? 1 : Math.exp(-(hours - GREAT_HOURS) / FADE_HOURS);
	return quietProject(ask) ? prompt * QUIET_PROJECT : prompt;
}

export type Responsiveness = {
	/** 0 to 1, or null with too little to go on. */
	score: number | null;
	standing: string;
	/** Hours, across everything answered. */
	median: number | null;
	answered: number; lapsed: number; open: number; quiet: number;
};

export function responsiveness(asks: Ask[], now = new Date()): Responsiveness {
	const worths = asks.map(ask => worth(ask, now)).filter((value): value is number => value !== null);
	const times = asks.filter(ask => ask.answeredAt).map(ask => hoursBetween(ask.askedAt, ask.answeredAt!)).sort((a, b) => a - b);
	const score = worths.length >= ENOUGH ? worths.reduce((sum, value) => sum + value, 0) / worths.length : null;
	return {
		score, standing: score === null ? '' : STANDINGS.find(([floor]) => score >= floor)![1],
		median: times.length ? (times[Math.floor((times.length - 1) / 2)] + times[Math.ceil((times.length - 1) / 2)]) / 2 : null,
		answered: times.length, lapsed: asks.filter(ask => ask.lapsedAt).length,
		open: asks.filter(ask => !ask.answeredAt && !ask.lapsedAt).length, quiet: asks.filter(quietProject).length
	};
}

/** "under an hour", "5 hours", "2 days". */
export const span = (hours: number) =>
	hours < 1 ? 'under an hour' : hours < 36 ? `${Math.round(hours)} ${Math.round(hours) === 1 ? 'hour' : 'hours'}` : `${Math.round(hours / 24)} days`;

/** The detail behind the number, for a tooltip. */
export function explained(r: Responsiveness): string {
	const total = r.answered + r.lapsed + r.open;
	return [
		r.median === null ? '' : `Median response: ${span(r.median)}.`,
		`${r.answered} of ${total} answered${r.lapsed ? `, ${r.lapsed} ran out of time` : ''}${r.open ? `, ${r.open} still open` : ''}, over the last 90 days.`,
		r.quiet ? `${r.quiet} ${r.quiet === 1 ? 'was a project' : 'were projects'} left quiet for 10 days, which counts against you even once logged.` : '',
		`Answering within ${GREAT_HOURS} hours counts in full.`
	].filter(Boolean).join(' ');
}
