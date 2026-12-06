// One number for how promptly someone shows up for things: answering what Atlas asks (responsiveness.ts) and
// arriving on time to AISF sessions (timeliness.ts). The mean of whichever of the two has enough to go on.
// Shown only to the person, in Your status on their Account page. Nothing acts on it.
import { ENOUGH as ENOUGH_ASKS, explained as explainAsks, span, type Responsiveness } from './responsiveness.ts';
import { ENOUGH as ENOUGH_CHECKINS, explained as explainCheckIns, type Timeliness } from './timeliness.ts';

export const STANDINGS = [[0.85, 'Great'], [0.65, 'Good'], [0.4, 'Fair'], [0, 'Room to grow']] as const;

export type Promptness = { score: number | null; standing: string; detail: string; explained: string };

export function promptness(asks: Responsiveness | null, checkIns: Timeliness | null): Promptness {
	const scores = [asks?.score, checkIns?.score].filter((value): value is number => typeof value === 'number');
	const score = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
	const detail = [
		asks && asks.median !== null ? `answers in ${span(asks.median)}` : '',
		checkIns ? (checkIns.late ? `late to ${checkIns.late} of ${checkIns.counted} sessions` : `on time to all ${checkIns.counted} sessions`) : ''
	].filter(Boolean).join(', ');
	const explained = [
		asks ? (asks.score === null ? `Answering Atlas: a score needs ${ENOUGH_ASKS} things it has asked of you.` : `Answering Atlas: ${explainAsks(asks)}`) : '',
		checkIns ? (checkIns.score === null ? `Arriving on time: a score needs ${ENOUGH_CHECKINS} AISF check-ins.` : `Arriving on time: ${explainCheckIns(checkIns)}`) : '',
		scores.length > 1 ? 'The number is the mean of the two.' : ''
	].filter(Boolean).join('\n');
	return { score, standing: score === null ? '' : STANDINGS.find(([floor]) => score >= floor)![1], detail, explained };
}
