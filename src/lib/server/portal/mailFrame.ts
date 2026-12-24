// The look every sign-in email shares: the MAIA logo and one centered card, in the portal's font.
// Built for mail clients, so tables and inline styles only. Chakra Petch loads where the client allows
// web fonts (Apple Mail, iOS); Gmail and Outlook show the device's own font instead. Logo: only the
// mark is a picture, in a purple that shows on light and dark. The name beside it is text, so
// clients that recolor mail for dark mode keep it readable.

export const escape = (value: string) =>
	value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const FONT = "'Chakra Petch', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const INK = '#191522';
const MUTED = '#6b6376';
const CANVAS = '#eeecf2';
const BORDER = '#d8d4df';
const ACTION = '#6b43b8';
// Always the live address: mail is read away from the server that sent it.
const MARK = 'https://portal.mitaialignment.org/images/brand/maia-mark-email.png';

const row = (kind: string, style: string, content: string) =>
	`<tr><td class="${kind}" align="center" style="font-family:${FONT};${style}">${content}</td></tr>`;

export const heading = (content: string) => row('ink', `font-size:20px;font-weight:600;line-height:1.35;color:${INK};padding-bottom:12px;`, content);
export const paragraph = (content: string) => row('muted', `font-size:15px;line-height:1.5;color:${MUTED};padding-bottom:20px;`, content);
export const note = (content: string) => row('muted', `font-size:13px;line-height:1.5;color:${MUTED};`, content);
/** Alone in its cell, so a double-click selects just the digits. The left padding evens out the last digit's spacing. */
export const codeRow = (code: string) =>
	row('ink code', `font-size:44px;font-weight:600;line-height:1.2;letter-spacing:6px;color:${INK};padding:0 0 24px 6px;-webkit-user-select:all;user-select:all;`, code);
export const button = (label: string, link: string) => {
	const href = escape(link);
	return `<tr><td align="center" style="padding-bottom:28px;">
			<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:46px;v-text-anchor:middle;width:220px;" arcsize="18%" stroke="f" fillcolor="${ACTION}"><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center></v:roundrect><![endif]-->
			<!--[if !mso]><!--><a class="button" href="${href}" target="_blank" style="display:inline-block;padding:12px 40px;font-family:${FONT};font-size:16px;font-weight:600;line-height:22px;color:#ffffff;text-decoration:none;border-radius:8px;background-color:${ACTION};">${label}</a><!--<![endif]-->
		</td></tr>`;
};

export const mailFrame = (title: string, rows: string[]) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;600&display=swap" rel="stylesheet">
<!--[if mso]><style>td, a, span { font-family: Arial, sans-serif !important; }</style><![endif]-->
<style>
	body { margin: 0; padding: 0; }
	a.button:hover { background-color: #5a3799 !important; }
	@media (prefers-color-scheme: dark) {
		.canvas { background-color: #1d1427 !important; }
		.card { background-color: #251a31 !important; border-color: #463650 !important; }
		.ink { color: #f7f3fa !important; }
		.muted { color: #b8afc4 !important; }
	}
	@media (max-width: 480px) { .card { padding: 32px 22px !important; } }
</style>
</head>
<body class="canvas" style="margin:0;padding:0;background-color:${CANVAS};">
<table role="presentation" class="canvas" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CANVAS};">
<tr><td align="center" style="padding:40px 16px;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;">
	<tr><td class="card" style="background-color:#ffffff;border:1px solid ${BORDER};border-radius:12px;padding:36px;">
		<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
		<tr><td align="center" style="padding-bottom:32px;">
			<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
				<td valign="middle" style="padding-right:10px;"><img src="${MARK}" width="48" height="32" alt="" style="display:block;border:0;"></td>
				<td class="ink" valign="middle" style="font-family:${FONT};font-size:18px;font-weight:600;line-height:32px;color:${INK};">MIT AI Alignment</td>
			</tr></table>
		</td></tr>
		${rows.join('\n\t\t')}
		</table>
	</td></tr>
	</table>
</td></tr>
</table>
</body>
</html>`;
