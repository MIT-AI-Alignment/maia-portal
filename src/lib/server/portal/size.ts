// How much data a page is sent, for the logs: the total and the largest collections, in KB. Never the contents.
import type { Database } from '$lib/portal/model';

export function noteSize(where: string, state: Database) {
	const sizes = Object.entries(state).map(([name, value]) => [name, Math.round(JSON.stringify(value).length / 1024)] as const);
	const total = sizes.reduce((sum, [, size]) => sum + size, 0);
	if (total < 300) return;
	const largest = [...sizes].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, size]) => `${name} ${size}`).join(', ');
	console.log(`Portal ${where}: ${total} KB (${largest})`);
}
