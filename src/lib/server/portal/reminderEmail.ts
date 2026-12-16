// Atlas's reminders as an email (atlas.ts), for people with Email checked on their Profile: the same words and
// buttons as the Slack message, each button opening the page that deals with the reminder. Same look as the
// sign-in email: tables and inline styles only, so it holds up in mail clients.
import { named, type Reminder } from '../../portal/atlas.ts';

const HEAD = "'Chakra Petch', 'Segoe UI', Helvetica, Arial, sans-serif";
const BODY = "'Space Grotesk', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const INK = '#191522';
const MUTED = '#736b7e';
const CANVAS = '#e3e1e8';
const CARD = '#ffffff';
const BORDER = '#cbc6d3';
const ACTION = '#6b43b8';

const escape = (value: string) =>
	value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const lines = (value: string) => escape(value).replace(/\n/g, '<br>');

/** `name` writes a person, `address` makes a reminder's page a full address, `settings` is where Email is unchecked. */
export function reminderEmail({ first, list, name, address, settings }: {
	first: string; list: Pick<Reminder, 'text' | 'note' | 'action' | 'href' | 'also' | 'news'>[]; name: (id: string) => string; address: (href: string) => string; settings: string;
}) {
	const items = list.map(item => ({
		text: named(item.text, name), note: item.note ? named(item.note, name) : '',
		buttons: [item, ...(item.also ? [item.also] : [])].map(button => ({ label: button.action, href: address(button.href) }))
	}));
	const opening = items[0].text.split('\n')[0].replace(/[.:]$/, '');
	const subject = items.length > 1 ? `MAIA: ${items.length} things for you` : opening.length > 90 ? `${opening.slice(0, 89).trimEnd()}…` : opening;
	const greeting = items.length > 1 ? `Hi ${first}. A few things from MAIA:` : list[0].news ? '' : `Hi ${first}.`;
	const footer = 'Choose how MAIA notifies you on your Account page';
	const text = [
		greeting,
		...items.map(item => [item.text, item.note, ...item.buttons.map(button => `${button.label}: ${button.href}`)].filter(Boolean).join('\n')),
		`${footer}: ${settings}`
	].filter(Boolean).join('\n\n');

	const button = ({ label, href }: { label: string; href: string }, second: boolean) =>
		`<a class="${second ? 'second' : 'button'}" href="${escape(href)}" target="_blank" style="display:inline-block;margin:0 8px 8px 0;padding:9px 18px;font-family:${HEAD};font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;border:1px solid ${second ? BORDER : ACTION};${second ? `color:${INK};` : `color:#ffffff;background-color:${ACTION};`}">${escape(label)}</a>`;
	const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600&family=Space+Grotesk:wght@400;500&display=swap" rel="stylesheet">
<style>
	body { margin: 0; padding: 0; }
	@media (prefers-color-scheme: dark) {
		.canvas { background-color: #1d1427 !important; }
		.card { background-color: #251a31 !important; border-color: #463650 !important; }
		.ink, .second { color: #f7f3fa !important; }
		.muted, .muted a { color: #b8afc4 !important; }
		.rule, .second { border-color: #463650 !important; }
	}
	@media (max-width: 480px) { .pad { padding: 24px 20px 16px !important; } }
</style>
</head>
<body class="canvas" style="margin:0;padding:0;background-color:${CANVAS};">
<table role="presentation" class="canvas" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CANVAS};">
<tr><td align="center" style="padding:40px 16px;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
	<tr><td class="ink" style="padding:0 4px 16px;font-family:${HEAD};font-size:18px;font-weight:600;letter-spacing:2px;color:${INK};">MAIA</td></tr>
	<tr><td class="card pad" style="background-color:${CARD};border:1px solid ${BORDER};border-radius:12px;padding:28px 32px 20px;">
		<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${greeting ? `		<tr><td class="ink" style="font-family:${BODY};font-size:16px;line-height:1.55;color:${INK};padding-bottom:12px;">${escape(greeting)}</td></tr>\n` : ''}${items.map((item, index) => `		<tr><td class="ink rule" style="${index ? `border-top:1px solid ${BORDER};padding-top:20px;` : ''}font-family:${BODY};font-size:16px;line-height:1.55;color:${INK};padding-bottom:${item.note ? 4 : 14}px;">${lines(item.text)}</td></tr>
${item.note ? `		<tr><td class="muted" style="font-family:${BODY};font-size:14px;line-height:1.55;color:${MUTED};padding-bottom:14px;">${lines(item.note)}</td></tr>\n` : ''}		<tr><td style="padding-bottom:12px;">${item.buttons.map((one, at) => button(one, at > 0)).join('')}</td></tr>`).join('\n')}
		</table>
	</td></tr>
	<tr><td class="muted" style="padding:16px 4px 0;font-family:${BODY};font-size:13px;line-height:1.55;color:${MUTED};"><a href="${escape(settings)}" target="_blank" style="color:${MUTED};">${footer}</a></td></tr>
	</table>
</td></tr>
</table>
</body>
</html>`;
	return { subject, text, html };
}
