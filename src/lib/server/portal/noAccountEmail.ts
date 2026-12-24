// The email for someone who asks for a sign-in code with an address the portal has no account for
// (auth/link): there is no account yet, and the support form is where to ask for one. Same look as the
// sign-in email (mailFrame.ts).
import { button, escape, heading, mailFrame, note, paragraph } from './mailFrame';

const IGNORE = "If you didn't try to sign in, you can safely ignore this email.";

export function noAccountEmail({ address, form }: { address: string; form: string }) {
	const subject = '[MAIA Portal] No account for this email yet';
	const other = 'If you use a different email with MAIA, try signing in with that one. Otherwise, ask us for an account.';
	const text = `There's no portal account for ${address} yet.\n\n${other}\n\n${form}\n\n${IGNORE}`;
	const html = mailFrame(subject, [
		heading('No account for this email yet'),
		paragraph(`<span class="ink" style="color:#191522;">${escape(address)}</span><br><br>${other}`),
		button('Ask for an account', form),
		note(IGNORE.replace(', ', ',<br>'))
	]);
	return { subject, text, html };
}
