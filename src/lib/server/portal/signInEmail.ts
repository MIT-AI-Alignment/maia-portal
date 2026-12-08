// The sign-in email (auth/link): a plain-text part and an HTML part built for mail clients, so
// tables and inline styles only. Chakra Petch and Space Grotesk load where the client allows web
// fonts (Apple Mail, iOS) and fall back to system fonts elsewhere (Gmail, Outlook). The code sits
// alone in its own cell so a double-click selects just the six digits.

const escape = (value: string) =>
	value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const HEAD = "'Chakra Petch', 'Segoe UI', Helvetica, Arial, sans-serif";
const BODY = "'Space Grotesk', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', 'Courier New', monospace";
const INK = '#191522';
const MUTED = '#736b7e';
const CANVAS = '#e3e1e8';
const CARD = '#ffffff';
const BORDER = '#cbc6d3';
const ACTION = '#6b43b8';

export function signInEmail({ name, code, link, minutes }: { name: string; code: string; link: string; minutes: number }) {
	const first = name.split(' ')[0];
	const subject = `${code} is your MAIA portal sign-in code`;
	const text = `Hi ${first},\n\nYour sign-in code for the MAIA portal is ${code}.\n\nOr open this link:\n\n${link}\n\nBoth work for ${minutes} minutes. You will stay signed in on that browser for six months.\nIf you did not ask for this, ignore this email.`;
	const href = escape(link);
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
	a.button:hover { background-color: #5a3799 !important; }
	@media (prefers-color-scheme: dark) {
		.canvas { background-color: #1d1427 !important; }
		.card { background-color: #251a31 !important; border-color: #463650 !important; }
		.ink { color: #f7f3fa !important; }
		.muted { color: #b8afc4 !important; }
		.codebox { background-color: #1d1427 !important; border-color: #463650 !important; color: #f7f3fa !important; }
		.rule { border-color: #463650 !important; }
	}
	@media (max-width: 480px) {
		.pad { padding: 28px 22px !important; }
		.code { font-size: 32px !important; letter-spacing: 8px !important; }
	}
</style>
</head>
<body class="canvas" style="margin:0;padding:0;background-color:${CANVAS};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your code is ${code}. It works for ${minutes} minutes.</div>
<table role="presentation" class="canvas" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CANVAS};">
<tr><td align="center" style="padding:40px 16px;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
	<tr><td class="ink" style="padding:0 4px 16px;font-family:${HEAD};font-size:18px;font-weight:600;letter-spacing:2px;color:${INK};">MAIA</td></tr>
	<tr><td class="card pad" style="background-color:${CARD};border:1px solid ${BORDER};border-radius:12px;padding:36px 36px 32px;">
		<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
		<tr><td class="ink" style="font-family:${HEAD};font-size:22px;font-weight:600;line-height:1.3;color:${INK};padding-bottom:8px;">Sign in to the MAIA portal</td></tr>
		<tr><td class="muted" style="font-family:${BODY};font-size:15px;line-height:1.55;color:${MUTED};padding-bottom:24px;">Hi ${escape(first)}, here is your sign-in code. Type it on the sign-in page, or use the button below.</td></tr>
		<tr><td align="center" style="padding-bottom:24px;">
			<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
				<td class="codebox code" align="center" style="background-color:#f4f2f7;border:1px solid ${BORDER};border-radius:10px;padding:18px 12px 18px 24px;font-family:${MONO};font-size:38px;font-weight:700;letter-spacing:12px;color:${INK};-webkit-user-select:all;user-select:all;">${code}</td>
			</tr></table>
		</td></tr>
		<tr><td align="center" style="padding-bottom:24px;">
			<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
				<td align="center" bgcolor="${ACTION}" style="border-radius:8px;">
					<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:46px;v-text-anchor:middle;width:220px;" arcsize="18%" stroke="f" fillcolor="${ACTION}"><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">Sign in</center></v:roundrect><![endif]-->
					<!--[if !mso]><!--><a class="button" href="${href}" target="_blank" style="display:inline-block;padding:13px 40px;font-family:${HEAD};font-size:16px;font-weight:600;letter-spacing:0.5px;color:#ffffff;text-decoration:none;border-radius:8px;background-color:${ACTION};">Sign in</a><!--<![endif]-->
				</td>
			</tr></table>
		</td></tr>
		<tr><td class="muted rule" style="border-top:1px solid ${BORDER};padding-top:20px;font-family:${BODY};font-size:13px;line-height:1.55;color:${MUTED};">The code and the button both work for ${minutes} minutes. You will stay signed in on that browser for six months.<br><br>If you did not ask for this, you can ignore this email.</td></tr>
		</table>
	</td></tr>
	</table>
</td></tr>
</table>
</body>
</html>`;
	return { subject, text, html };
}
