// Turns the rows of a table or form into the bars or points of a chart.
import type { Cell, ChartSpec, ProjectPage } from './model.ts';

export type Point = { label: string; value: number };

const label = (value: Cell | undefined) => (value === undefined || value === '' ? 'No answer' : value === true ? 'Yes' : value === false ? 'No' : String(value));
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * One point per distinct value of the group-by column. Dates and numbers run in order,
 * choices in the order they were written, anything else biggest first; past `limit`
 * the smallest groups fold into "Other".
 */
export function chartPoints(source: ProjectPage, spec: ChartSpec, limit = 12): Point[] {
	const column = source.columns.find(item => item.id === spec.groupBy);
	if (!column) return [];
	const measured = spec.measure !== 'count' && source.columns.some(item => item.id === spec.valueOf && item.type === 'number');
	const groups = new Map<string, number[]>();
	for (const row of source.rows) {
		const key = label(row.cells[column.id]);
		const value = measured ? row.cells[spec.valueOf!] : 1;
		if (typeof value !== 'number') continue;
		groups.set(key, [...(groups.get(key) ?? []), value]);
	}
	const total = (values: number[]) => {
		const sum = values.reduce((a, b) => a + b, 0);
		return round(spec.measure === 'average' && measured ? sum / values.length : sum);
	};
	const entries = [...groups.entries()];
	if (column.type === 'date') entries.sort((a, b) => a[0].localeCompare(b[0]));
	else if (column.type === 'number') entries.sort((a, b) => Number(a[0]) - Number(b[0]));
	else if (column.type === 'choice') {
		const order = (key: string) => { const at = (column.options ?? []).indexOf(key); return at < 0 ? 999 : at; };
		entries.sort((a, b) => order(a[0]) - order(b[0]));
	} else entries.sort((a, b) => total(b[1]) - total(a[1]));
	const ordered = column.type === 'date' || column.type === 'number';
	if (entries.length <= limit) return entries.map(([key, values]) => ({ label: key, value: total(values) }));
	// Too many to read: a run of dates keeps its latest stretch, categories keep the biggest and fold the rest.
	if (ordered) return entries.slice(-limit).map(([key, values]) => ({ label: key, value: total(values) }));
	const ranked = [...entries].sort((a, b) => total(b[1]) - total(a[1]));
	const keep = new Set(ranked.slice(0, limit - 1).map(([key]) => key));
	const rest = entries.filter(([key]) => !keep.has(key)).flatMap(([, values]) => values);
	return [...entries.filter(([key]) => keep.has(key)).map(([key, values]) => ({ label: key, value: total(values) })), { label: 'Other', value: total(rest) }];
}
