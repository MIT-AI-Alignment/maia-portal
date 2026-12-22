// How much data a tab is sent, for the logs: the total and the largest parts, in KB. Never the contents.
export function noteSize(where: string, parts: { name: string; json: string }[]) {
	const sizes = parts.map(({ name, json }) => [name, Math.round(json.length / 1024)] as const);
	const total = sizes.reduce((sum, [, size]) => sum + size, 0);
	if (total < 300) return;
	const largest = [...sizes].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, size]) => `${name} ${size}`).join(', ');
	console.log(`Portal ${where}: ${total} KB (${largest})`);
}
