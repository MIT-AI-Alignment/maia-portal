import type { Forecast, Question } from './model.ts';

// Brier score for a binary question: squared error between the stated probability
// and the outcome. 0 is perfect, 0.25 is what always answering 50% earns, 1 is worst.
export const brier = (p: number, outcome: boolean) => (p - (outcome ? 1 : 0)) ** 2;

export type ScoredForecast = { question: Question; p: number; score: number };

/** A person's scored forecasts on resolved questions, oldest resolution first. */
export function scored(personId: string, questions: Question[], forecasts: Forecast[]): ScoredForecast[] {
	const mine = new Map(forecasts.filter(f => f.personId === personId).map(f => [f.questionId, f.p]));
	return questions
		.filter(q => q.outcome !== undefined && mine.has(q.id))
		.sort((a, b) => (a.resolvedAt ?? '').localeCompare(b.resolvedAt ?? ''))
		.map(question => {
			const p = mine.get(question.id)!;
			return { question, p, score: brier(p, question.outcome!) };
		});
}

export const mean = (values: number[]) =>
	values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;

/** Running mean Brier score after each resolution. */
export function runningMean(items: ScoredForecast[]): { at: string; value: number }[] {
	let total = 0;
	return items.map((item, index) => {
		total += item.score;
		return { at: item.question.resolvedAt ?? '', value: total / (index + 1) };
	});
}

export function median(values: number[]): number | undefined {
	if (!values.length) return;
	const sorted = [...values].sort((a, b) => a - b);
	const middle = sorted.length >> 1;
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export type LeaderboardRow = { personId: string; score: number; count: number };

/** Ranked by mean Brier score; people with fewer than `minimum` resolved forecasts are left out. */
export function leaderboard(personIds: string[], questions: Question[], forecasts: Forecast[], minimum = 3): LeaderboardRow[] {
	return personIds
		.map(personId => {
			const items = scored(personId, questions, forecasts);
			return { personId, score: mean(items.map(item => item.score)) ?? 1, count: items.length };
		})
		.filter(row => row.count >= minimum)
		.sort((a, b) => a.score - b.score);
}

// A fair board. Raw Brier scores reward picking easy questions, and a short lucky run
// can top a table. So each forecast is compared with what everyone else said on the same
// question, and people are ranked by the cautious end of an interval around their average.
export type Standing = { personId: string; count: number; brier: number; skill: number; low: number; high: number };

/** Two-sided 90% t value for n forecasts: wide for a handful, settling near 1.645. */
const T90 = [0, 0, 6.31, 2.92, 2.35, 2.13, 2.02, 1.94, 1.89, 1.86, 1.83, 1.81, 1.8, 1.78, 1.77, 1.76, 1.75];
const spread = (n: number) => T90[n] ?? (n <= 30 ? 1.72 : 1.66);

/**
 * `skill` is the average, over the resolved questions a person forecast, of
 * (mean Brier of the other forecasters on that question) minus (their own Brier).
 * Above zero is better than the room. `low` and `high` bound it at 90%; the board is
 * ordered by `low`. Questions nobody else forecast count toward Brier but not skill.
 */
export function standings(personIds: string[], questions: Question[], forecasts: Forecast[], minimum = 5): Standing[] {
	const resolved = questions.filter(q => q.outcome !== undefined);
	const byQuestion = new Map(resolved.map(q => [q.id, forecasts.filter(f => f.questionId === q.id && !f.sealed)]));
	return personIds.flatMap(personId => {
		const own: number[] = [], edges: number[] = [];
		for (const question of resolved) {
			const all = byQuestion.get(question.id)!;
			const mine = all.find(f => f.personId === personId);
			if (!mine) continue;
			const score = brier(mine.p, question.outcome!);
			own.push(score);
			const others = all.filter(f => f.personId !== personId).map(f => brier(f.p, question.outcome!));
			if (others.length) edges.push(mean(others)! - score);
		}
		if (edges.length < minimum) return [];
		const skill = mean(edges)!;
		const deviation = Math.sqrt(edges.reduce((sum, edge) => sum + (edge - skill) ** 2, 0) / (edges.length - 1 || 1));
		const half = spread(edges.length) * deviation / Math.sqrt(edges.length);
		return [{ personId, count: edges.length, brier: mean(own)!, skill, low: skill - half, high: skill + half }];
	}).sort((a, b) => b.low - a.low || b.skill - a.skill);
}

export const MINIMUM_RESOLVED = 5;
