// Svelte 4 drops the whitespace at the start of an element's content, so `<span> {email}</span>` renders
// "go toemail" with no space. Every leading space has to sit outside the element, or be written as {' '}.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';

const files = dir => readdirSync(dir).flatMap(name => {
	const path = join(dir, name);
	return statSync(path).isDirectory() ? files(path) : path.endsWith('.svelte') ? [path] : [];
});

export function droppedSpaces(source) {
	const found = [];
	const walk = node => {
		if (!node || typeof node !== 'object') return;
		const kids = node.children ?? [];
		const first = kids[0];
		// A space or tab right after the opening tag (a newline there is just layout).
		if ((node.type === 'Element' || node.type === 'InlineComponent') && first?.type === 'Text' && /^[ \t]/.test(first.data) && kids.length > 1 && !['pre', 'textarea'].includes(node.name)) {
			found.push(source.slice(0, node.start).split('\n').length);
		}
		for (const value of Object.values(node)) {
			if (Array.isArray(value)) value.forEach(walk);
			else if (value && typeof value === 'object' && value.type) walk(value);
		}
	};
	// Scripts are TypeScript, which the markup parser can't read; blank them out, keeping the line numbers.
	walk(parse(source.replace(/<(script|style)[^>]*>[\s\S]*?<\/(script|style)>/g, block => block.replace(/[^\n]/g, ' '))).html);
	return found;
}

test('the check finds a space Svelte would drop', () => {
	assert.deepEqual(droppedSpaces('<p>Invites go to<span class="m"> {email}</span></p>'), [1]);
	assert.deepEqual(droppedSpaces('<p>Invites go to <span class="m">{email}</span></p>'), []);
	assert.deepEqual(droppedSpaces('<p>Invites go to<span>{\' \'}{email}</span></p>'), []);
});

test('no portal element starts with a space Svelte would drop', () => {
	const bad = ['src/routes/portal', 'src/lib/portal'].flatMap(files).flatMap(path => droppedSpaces(readFileSync(path, 'utf8')).map(line => `${path}:${line}`));
	assert.deepEqual(bad, []);
});
