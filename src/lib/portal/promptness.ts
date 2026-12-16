// One number out of 100 for how promptly someone shows up for things: answering what Atlas asks
// (responsiveness.ts) and arriving on time to AISF sessions (timeliness.ts). Each of those is 0 to 1; this is
// the mean of whichever has enough to go on, times 100. Exec see everyone's in Admin > Promptness; nobody is
// shown their own anywhere else. Nothing acts on it.
import { responsiveness, type Ask } from './responsiveness.ts';
import type { Timeliness } from './timeliness.ts';

export type Promptness = {
	/** 0 to 100, or null with too little to go on. */
	score: number | null;
	/** Median hours to answer Atlas, or null with nothing answered. */
	hours: number | null;
	/** AISF sessions checked in to, and how many of those late. */
	sessions: number; late: number;
};

export function promptness(asks: Ask[], checkIns: Timeliness | undefined, now = new Date()): Promptness {
	const answers = responsiveness(asks, now);
	const scores = [answers.score, checkIns?.score].filter((value): value is number => typeof value === 'number');
	return {
		score: scores.length ? Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 100) : null,
		hours: answers.median, sessions: checkIns?.counted ?? 0, late: checkIns?.late ?? 0
	};
}
