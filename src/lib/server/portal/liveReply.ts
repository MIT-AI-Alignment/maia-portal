// Atlas's reply as it is being written: posted once its first sentence is there, then edited as more comes, and
// finished with its buttons, graphs and tables (ask.ts). Slack's own streaming (chat.startStream) is not used, because
// outside a thread it is refused, and Atlas answers where the question was written. Needs only chat:write.
import { closingLinks, undashed } from '../../portal/atlasVoice.ts';

type Sent = { ok: boolean; error?: string; ts?: string };
type Send = (method: string, body: Record<string, string>) => Promise<Sent>;

/** Between two edits. Slack takes about 50 a minute from an app. */
const PACE = 1500;
/** Slack takes this much text in a message edited without blocks. */
const PLAIN = 3900;
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

/** Text as sections, which Slack takes up to 3,000 characters of. */
export const sections = (text: string): object[] => (text.match(/[\s\S]{1,2900}/g) ?? []).map(part => ({ type: 'section', text: { type: 'mrkdwn', text: part } }));

/** What can be shown of a reply that is still being written: whole words, no half a link, bold closed. */
export function soFar(written: string): string {
	let text = written.replace(/\S*$/, '').replace(/<[^>\n]*$/, '').replace(/[\s•—–-]+$/, '');
	text = closingLinks(undashed(text)).text;
	const line = text.slice(text.lastIndexOf('\n') + 1).replace(/<[^>]*>/g, '');
	if ((line.match(/\*/g) ?? []).length % 2) text = text.endsWith('*') ? text.slice(0, -1).trimEnd() : `${text}*`;
	return text;
}

/** Enough to be worth a notification: a sentence or a line, or a good part of a long one. */
const begun = (text: string) => text.length >= 160 || (text.length >= 40 && /[.!?:]["”*_)]*(\s|$)|\n/.test(text));

/** One reply. `show` gives it the words so far, `finish` makes it what it should be, and `drop` takes it away.
 * `started` runs once, when the first words are in Slack. */
export function liveReply(slack: Send, where: Record<string, string>, started: () => unknown = () => {}, pace = PACE) {
	let ts: string | undefined, shown = '', wanted = '', over = false, last = 0;
	let timer: ReturnType<typeof setTimeout> | undefined, sending: Promise<void> | undefined;

	const post = (text: string, blocks?: object[]) => slack('chat.postMessage', { ...where, text, ...(blocks ? { blocks: JSON.stringify(blocks) } : {}), unfurl_links: 'false' });
	const edit = (text: string, blocks = text.length > PLAIN ? sections(text) : undefined) =>
		// Without parse, an edit reads links differently from a new message.
		slack('chat.update', { channel: where.channel, ts: ts!, text, parse: 'none', ...(blocks ? { blocks: JSON.stringify(blocks) } : {}) }).catch((problem: unknown): Sent => ({ ok: false, error: String(problem) }));

	const next = () => {
		if (over || sending || timer || wanted === shown) return;
		timer = setTimeout(() => {
			timer = undefined;
			sending = send().finally(() => { sending = undefined; last = Date.now(); next(); });
		}, Math.max(0, last + pace - Date.now()));
	};
	const send = async () => {
		const text = wanted;
		const got = ts ? await edit(text) : await post(text).catch((problem: unknown): Sent => ({ ok: false, error: String(problem) }));
		// Slack is busy or won't have it: the rest comes when the reply is finished.
		if (!got.ok) { over = true; console.error('Atlas could not show a reply as it was written', got.error); return; }
		shown = text;
		if (!ts) { ts = got.ts; started(); }
	};
	const stop = async () => { over = true; clearTimeout(timer); await sending; };

	const drop = async () => {
		await stop();
		if (!ts) return;
		const gone = await slack('chat.delete', { channel: where.channel, ts }).catch((problem: unknown): Sent => ({ ok: false, error: String(problem) }));
		if (!gone.ok) console.error('Atlas could not take back a reply', gone.error);
		ts = undefined;
	};
	return {
		/** Something written before a look-up stays until the words that take its place are as long, so nothing shrinks and grows again. */
		show(written: string) {
			const text = soFar(written);
			if (over || text.length <= wanted.length || (!ts && !begun(text))) return;
			wanted = text;
			next();
		},
		async finish(text: string, blocks?: object[]): Promise<Sent> {
			await stop();
			if (!ts) return post(text, blocks);
			let got = await edit(text, blocks);
			// A block Slack will not take is for whoever made it to leave out.
			const refused = () => !got.ok && !/block/.test(got.error ?? '');
			if (refused()) { await pause(pace); got = await edit(text, blocks); }
			if (!refused()) return got;
			console.error('Atlas could not finish a reply in place', got.error);
			await drop();
			return post(text, blocks);
		},
		drop
	};
}
