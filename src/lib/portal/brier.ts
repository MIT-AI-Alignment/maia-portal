import type { Forecast, Question } from './model';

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
