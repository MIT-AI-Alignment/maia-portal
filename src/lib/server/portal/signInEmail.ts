// The sign-in email (auth/link): a plain-text part and an HTML part in the look of mailFrame.ts.
import { button, codeRow, heading, mailFrame, note } from './mailFrame';

const IGNORE = "If you didn't request this code, you can safely ignore this email.";

export function signInEmail({ code, link }: { code: string; link: string }) {
	const subject = `[MAIA Portal] ${code} is your sign-in code`;
	const text = `Your sign-in code: ${code}\n\nOr sign in here:\n${link}\n\n${IGNORE}`;
	const html = mailFrame(subject, [heading('Your sign-in code'), codeRow(code), button('Sign in', link), note(IGNORE.replace(', ', ',<br>'))]);
	return { subject, text, html };
}
