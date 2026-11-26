// Text with light formatting, kept as Markdown: what Airtable's rich text fields hand
// over, and what the project notes pages store. `richHtml` turns it into safe HTML;
// `fromHtml` turns formatted text pasted from a web page or document into Markdown.

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (url: string, label: string) => `<a class="p-link" href="${url}" target="_blank" rel="noreferrer">${label}</a>`;

/** Bold, italics, strike-through, code, links and bare web addresses within one line. Everything else stays text. */
function inline(text: string): string {
	const held: string[] = [];
	const hold = (html: string) => `\u0000${held.push(html) - 1}\u0000`;
	let out = escape(text.replace(/\u0000/g, ''))
		.replace(/`([^`]+)`/g, (_, code) => hold(`<code>${code}</code>`))
		.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => hold(link(url, label)))
		.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (_, url) => hold(link(url, url)))
		.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, url => hold(link(url, url)))
		.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, (_, char) => hold(char))
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
		.replace(/(^|[\s(])_([^_\s][^_]*)_(?=$|[\s).,;:!?])/g, '$1<em>$2</em>')
		.replace(/~~([^~]+)~~/g, '<s>$1</s>');
	for (let pass = 0; pass < 2; pass++) out = out.replace(/\u0000(\d+)\u0000/g, (_, index) => held[Number(index)]);
	return out;
}

/**
 * Someone's written answer as HTML: each line they broke is its own paragraph (blank
 * lines add nothing more), lines that start with a bullet or a number become a list,
 * bold and italics show, and the stretches in `marks`
 * (offsets into the text, each with a kind) are highlighted.
 */
export function answerHtml(text: string, marks: { s: number; e: number; k: string }[] = []): string {
	// Private-use characters stand in for the highlight tags until the line is formatted.
	const OPEN = '\uE000', MID = '\uE001', CLOSE = '\uE002';
	const html: string[] = [];
	// A run of lines that start with "-", "*", "•" or "1." is one list; anything else ends it.
	let list = '';
	const close = () => { if (list) html.push(`</${list}>`); list = ''; };
	let at = 0;
	for (const raw of text.replace(/[\uE000-\uE002]/g, ' ').split('\n')) {
		const [start, end] = [at, at + raw.length];
		at = end + 1;
		if (!raw.trim()) continue;
		const bullet = raw.match(/^\s*(?:([-*•–])|\d+[.)])\s+(?=\S)/);
		const skip = bullet ? bullet[0].length : 0;
		// The highlights that touch this line, clipped to its words, put in from the end so offsets hold.
		let line = raw.slice(skip).replace(/\r/g, '');
		for (const mark of marks.filter(mark => mark.s < end && mark.e > start + skip).sort((a, b) => b.s - a.s)) {
			const [from, to] = [Math.max(mark.s, start + skip) - start - skip, Math.min(mark.e, end) - start - skip];
			line = `${line.slice(0, from)}${OPEN}${mark.k === 'ai' ? 'ai' : 'assisted'}${MID}${line.slice(from, to)}${CLOSE}${line.slice(to)}`;
		}
		const words = inline(line).replace(/\uE000(ai|assisted)\uE001/g, '<mark class="$1">').replace(/\uE002/g, '</mark>');
		if (bullet) {
			const kind = bullet[1] ? 'ul' : 'ol';
			if (list !== kind) { close(); html.push(`<${kind}>`); list = kind; }
			html.push(`<li>${words}</li>`);
		} else {
			close();
			html.push(`<p>${words}</p>`);
		}
	}
	close();
	return html.join('');
}

export function richHtml(markdown: string): string {
	const html: string[] = [];
	let list = '';
	let para: string[] = [];
	const flush = () => {
		if (para.length) html.push(`<p>${para.join('<br>')}</p>`);
		para = [];
	};
	const close = () => {
		if (list) html.push(`</${list}>`);
		list = '';
	};
	for (const line of markdown.replace(/\r/g, '').split('\n')) {
		const item = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/);
		const heading = line.match(/^(#{1,3})\s+(.*)$/);
		if (item) {
			flush();
			const kind = item[1] ? 'ul' : 'ol';
			if (list !== kind) { close(); html.push(`<${kind}>`); list = kind; }
			html.push(`<li>${item[3] ? (item[3] === ' ' ? '☐ ' : '☑ ') : ''}${inline(item[4])}</li>`);
		} else if (heading) {
			flush(); close();
			html.push(`<h${heading[1].length + 2}>${inline(heading[2])}</h${heading[1].length + 2}>`);
		} else if (!line.trim()) {
			flush(); close();
		} else {
			close();
			para.push(inline(line.replace(/^>\s?/, '')));
		}
	}
	flush(); close();
	return html.join('');
}

/** Formatted text from the clipboard, as Markdown. Browser only. */
export function fromHtml(html: string): string {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const walk = (node: Node): string => {
		if (node.nodeType === 3) return (node.textContent ?? '').replace(/\s+/g, ' ');
		if (node.nodeType !== 1) return '';
		const el = node as HTMLElement;
		const tag = el.tagName.toLowerCase();
		if (['script', 'style', 'head', 'meta', 'title'].includes(tag)) return '';
		const inner = () => [...el.childNodes].map(walk).join('');
		const bold = /^(b|strong)$/.test(tag) || /^(bold|[6-9]00)$/.test(el.style.fontWeight);
		const wrap = (mark: string, text: string) => (text.trim() ? text.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${mark}$2${mark}$3`) : text);
		if (tag === 'br') return '\n';
		if (tag === 'a') {
			const href = el.getAttribute('href') ?? '';
			const label = inner().trim();
			return /^https?:\/\//.test(href) ? (label && label !== href ? `[${label}](${href})` : href) : label;
		}
		if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Math.min(3, Number(tag[1])))} ${inner().trim()}\n\n`;
		if (tag === 'li') {
			const ordered = el.parentElement?.tagName === 'OL';
			const index = ordered ? [...el.parentElement!.children].indexOf(el) + 1 : 0;
			return `\n${ordered ? `${index}.` : '-'} ${inner().trim().replace(/\n+/g, ' ')}`;
		}
		if (tag === 'ul' || tag === 'ol') return `\n${inner()}\n\n`;
		if (tag === 'tr') return `\n${[...el.children].map(cell => walk(cell).trim()).join('  |  ')}`;
		if (/^(p|div|table|blockquote|section|article)$/.test(tag)) return `\n\n${bold ? wrap('**', inner()) : inner()}\n\n`;
		if (bold) return wrap('**', inner());
		if (/^(i|em)$/.test(tag) || el.style.fontStyle === 'italic') return wrap('*', inner());
		if (/^(s|del|strike)$/.test(tag)) return wrap('~~', inner());
		if (tag === 'code') return `\`${inner()}\``;
		return inner();
	};
	return walk(doc.body).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^[ \t]+/gm, '').trim();
}
