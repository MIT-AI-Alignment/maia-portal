// Changing the email someone signs in with, asked for on the Portal support form: what the emails, the Slack message
// and the page after the form say. server/portal/emailChange.ts sends them and makes the change.

/** A plain address, safe to show and to write to. Anything odder is left for a person to look at. */
export const plainEmail = (value: string) => /^[a-z0-9._%+-]{1,64}@([a-z0-9-]+\.)+[a-z]{2,}$/.test(value) && value.length <= 200;

export type Step = 'account' | 'address';
/** Whose word is needed first. Someone signed in has shown the account is theirs, except on exec, whose accounts open
 * everything: they confirm from the address MAIA has as well, as does anyone signed out. */
export const firstStep = (signedIn: boolean, exec: boolean): Step => (signedIn && !exec ? 'address' : 'account');

/** What the page says once the form is sent. Signed out, it never says whether an address has an account. */
export const afterChange = (step: Step, to: string, signedIn: boolean) =>
	step === 'address' ? `We sent an email to ${to}. Open it to finish the change.`
		: signedIn ? 'We sent you a link by email and Slack to confirm it’s you. After that, we’ll send one to your new address.'
			: `If ${to} is the email on your account, we sent a link there. Open it to go on with the change.`;
export const afterNoLogin = (tried: string[]) =>
	`If ${tried.join(' or ')} is the email on your account, we just sent a new code and sign-in link there. Check your spam folder too.`;

export type Mail = { subject: string; title: string; lines: string[]; button?: { label: string; link: string }; small?: string };
const first = (name: string) => name.split(' ')[0];

/** To the address MAIA has: is it you asking? */
export const accountMail = (name: string, email: string, link: string): Mail => ({
	subject: '[MAIA Portal] Confirm your new sign-in email', title: `Hi ${first(name)}, is this you?`,
	lines: [`Someone asked to sign in to your portal account with ${email}. If that was you, confirm it and we'll send a link to that address.`],
	button: { label: 'Yes, this is me', link }, small: "If you didn't ask for this, ignore this email and nothing will change."
});
/** To the new address: does it reach you? */
export const addressMail = (name: string, email: string, link: string): Mail => ({
	subject: '[MAIA Portal] Finish changing your sign-in email', title: `Hi ${first(name)}, almost done`,
	lines: [`Confirm this address and you can sign in to the portal with ${email}.`],
	button: { label: 'Confirm this email', link }, small: "If you didn't ask for this, you can safely ignore this email."
});
/** To a new address that already opens an account of its own. */
export const takenMail = (email: string): Mail => ({
	subject: '[MAIA Portal] This email already has an account', title: 'This email already has an account',
	lines: [`You can sign in to the portal with ${email} now.`, 'If you have two accounts and want them joined, reply to this email and we’ll do it.'],
	small: "If you didn't ask for this, you can safely ignore this email."
});
/** To the address MAIA had, once the change is made without its word. */
export const changedMail = (name: string, email: string): Mail => ({
	subject: '[MAIA Portal] New sign-in email added', title: `Hi ${first(name)}, your new email works`,
	lines: [`You can now sign in to the portal with ${email}. This address still works too.`],
	small: "If this wasn't you, reply to this email and we'll undo it."
});
export const slackAsk = (email: string) => `Someone asked to sign in to your MAIA portal account with ${email}. If that was you, confirm it here. If not, ignore this and nothing will change.`;
