// The email for someone who asks for a sign-in code with an address the portal has no account for
// (auth/link): there is no account yet, and the support form is where to ask for one. Same look as the
// sign-in email: tables and inline styles only, so it holds up in mail clients.

const HEAD = "'Chakra Petch', 'Segoe UI', Helvetica, Arial, sans-serif";
const BODY = "'Space Grotesk', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const INK = '#191522';
const MUTED = '#736b7e';
const CANVAS = '#e3e1e8';
const BORDER = '#cbc6d3';
const ACTION = '#6b43b8';

const escape = (value: string) =>
	value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

export function noAccountEmail({ address, form }: { address: string; form: string }) {
	const subject = 'No MAIA portal account for this address yet';
	const text = `Hi,\n\nSomeone, probably you, asked to sign in to the MAIA portal with ${address}. There's no portal account for this address yet.\n\nIf you've been part of MAIA, for example in AISF, as a member or at our events, fill in this form and we'll set you up:\n\n${form}\n\nIf you usually use a different email with MAIA, try signing in with that one first.\nIf you didn't ask to sign in, you can ignore this email.`;
	const href = escape(form);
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
		.ink { color: #f7f3fa !important; }
		.muted { color: #b8afc4 !important; }
		.rule { border-color: #463650 !important; }
	}
	@media (max-width: 480px) { .pad { padding: 28px 22px !important; } }
</style>
</head>
<body class="canvas" style="margin:0;padding:0;background-color:${CANVAS};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">There's no portal account for ${escape(address)} yet. Here's how to ask for one.</div>
<table role="presentation" class="canvas" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CANVAS};">
<tr><td align="center" style="padding:40px 16px;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
	<tr><td class="ink" style="padding:0 4px 16px;font-family:${HEAD};font-size:18px;font-weight:600;letter-spacing:2px;color:${INK};">MAIA</td></tr>
	<tr><td class="card pad" style="background-color:#ffffff;border:1px solid ${BORDER};border-radius:12px;padding:36px 36px 32px;">
		<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
		<tr><td class="ink" style="font-family:${HEAD};font-size:22px;font-weight:600;line-height:1.3;color:${INK};padding-bottom:8px;">No portal account for this address yet</td></tr>
		<tr><td class="muted" style="font-family:${BODY};font-size:15px;line-height:1.55;color:${MUTED};padding-bottom:16px;">Someone, probably you, asked to sign in to the MAIA portal with <span class="ink" style="color:${INK};">${escape(address)}</span>. We don't have an account for it.</td></tr>
		<tr><td class="muted" style="font-family:${BODY};font-size:15px;line-height:1.55;color:${MUTED};padding-bottom:24px;">If you've been part of MAIA, for example in AISF, as a member or at our events, tell us a little about it and we'll set you up.</td></tr>
		<tr><td align="center" style="padding-bottom:24px;">
			<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
				<td align="center" bgcolor="${ACTION}" style="border-radius:8px;">
					<a href="${href}" target="_blank" style="display:inline-block;padding:13px 32px;font-family:${HEAD};font-size:16px;font-weight:600;letter-spacing:0.5px;color:#ffffff;text-decoration:none;border-radius:8px;background-color:${ACTION};">Ask for an account</a>
				</td>
			</tr></table>
		</td></tr>
		<tr><td class="muted rule" style="border-top:1px solid ${BORDER};padding-top:20px;font-family:${BODY};font-size:13px;line-height:1.55;color:${MUTED};">If you usually use a different email with MAIA, try signing in with that one first.<br><br>If you didn't ask to sign in, you can ignore this email.</td></tr>
		</table>
	</td></tr>
	</table>
</td></tr>
</table>
</body>
</html>`;
	return { subject, text, html };
}
