// What the portal settles by itself when a Portal support form is sent: a new sign-in email, and a sign-in code for
// someone who can't log in. Anything else stays in the table for a person. These are answers to what someone just
// asked, so PORTAL_ONLY and REMINDERS (gate.ts) do not hold them back, but they go only to people who may sign in.
//
// A new address is added beside the roster one (portal.sign_in_emails) once a link sent to it is opened and confirmed.
// Whoever asks while signed out, and exec always, first confirm from the address or Slack account MAIA already has.
// Opening a link changes nothing until its button is pressed, since mail scanners open links.
import { env } from '$env/dynamic/private';
import { can, isExample, type Person } from '$lib/portal/model';
import { EMAIL_CHANGE, NO_LOGIN, ticked, type Answers } from '$lib/portal/portalForms';
import { accountMail, addressMail, afterChange, afterNoLogin, changedMail, firstStep, plainEmail, slackAsk, takenMail, type Mail, type Step } from '$lib/portal/emailChange';
import { EXEC_EMAIL } from './organizing';
import { directMessage } from './atlas';
import { sql } from './db';
import { markSupport } from './forms';
import { maySignIn } from './gate';
import { waitUntil } from './later';
import { button, escape, heading, mailFrame, note, paragraph } from './mailFrame';
import { hash, randomToken } from './session';
import { mailCode, newCode } from './signInCode';
import { accountOf, type Account } from './signInEmails';

const DAYS = 3;
/** Links a day for one account, so nobody can flood someone's inbox with them. */
const MOST = 4;
const mails = () => !!env.RESEND_API_KEY && !!env.PORTAL_MAIL_FROM;

async function send(to: string, mail: Mail): Promise<boolean> {
	if (!mails()) return false;
	const text = [mail.title, ...mail.lines, mail.button?.link, mail.small].filter(Boolean).join('\n\n');
	const html = mailFrame(mail.subject, [
		heading(escape(mail.title)), ...mail.lines.map(line => paragraph(escape(line))),
		...(mail.button ? [button(mail.button.label, mail.button.link)] : []), ...(mail.small ? [note(escape(mail.small))] : [])
	]);
	const sent = await fetch('https://api.resend.com/emails', {
		method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: env.PORTAL_MAIL_FROM, to, reply_to: EXEC_EMAIL, subject: mail.subject, text, html }), signal: AbortSignal.timeout(8000)
	}).catch(() => undefined);
	if (!sent?.ok) console.error('A sign-in email change message failed', sent?.status);
	return !!sent?.ok;
}

type Change = { person: Pick<Account, 'id' | 'name' | 'email'>; email: string; record: string; onlyThis: boolean; proven: boolean };

/** Sends the link for one step. False when it could not go, or enough went to this account today. */
async function sendLink(step: Step, change: Change, origin: string): Promise<boolean> {
	const { person, email, record, onlyThis, proven } = change;
	const token = randomToken();
	const [made] = await sql()`
		insert into portal.email_confirms (token_hash, person_id, email, step, proven, record, only_this, expires_at)
		select ${await hash(token)}, ${person.id}, ${email}, ${step}, ${proven}, ${record}, ${onlyThis}, now() + make_interval(days => ${DAYS})
		where (select count(*) from portal.email_confirms where person_id = ${person.id} and created_at > now() - interval '1 day') < ${MOST}
		returning 1`;
	if (!made) return false;
	// After the #, which browsers keep to themselves, so the token is not in any server's log.
	const link = `${origin}/portal/confirm-email/#${token}`;
	if (step === 'address') return send(email, addressMail(person.name, email, link));
	const [mailed, messaged] = await Promise.all([
		send(person.email, accountMail(person.name, email, link)),
		directMessage(person, slackAsk(email), [
			{ type: 'section', text: { type: 'plain_text', text: slackAsk(email) } },
			{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Yes, this is me' }, url: link }] }
		], true).catch(() => false)
	]);
	return mailed || messaged;
}

/** Says on the row how far it is, when it asks for nothing else. */
const settle = async ({ record, onlyThis }: Pick<Change, 'record' | 'onlyThis'>, status: 'In progress' | 'Done') => {
	if (onlyThis) await markSupport(record, status).catch(problem => console.error('A Portal support row was not updated', problem));
};

/** Writes to the new address: a link to confirm it, or word that it already opens an account. False when nothing went.
 * An address on someone else's account leaves the row open, as there may be two accounts to join. */
async function toNew(change: Change, origin: string): Promise<boolean> {
	const holder = await accountOf(change.email);
	const sent = holder ? await send(change.email, takenMail(change.email)) : await sendLink('address', change, origin);
	if (sent && (!holder || holder.id === change.person.id)) await settle(change, holder ? 'Done' : 'In progress');
	return sent;
}
async function toAccount(change: Change, origin: string): Promise<boolean> {
	const sent = await sendLink('account', change, origin);
	if (sent) await settle(change, 'In progress');
	return sent;
}

const clean = (address: string | undefined) => (address ?? '').trim().toLowerCase();
/** The account an address opens, to be written to at that address. Never an example, or someone who may not sign in. */
async function openTo(address: string): Promise<Account | undefined> {
	const account = await accountOf(address);
	return account && !isExample(account.id) && maySignIn(account) ? { ...account, email: address } : undefined;
}

/** Starts on what the portal can settle by itself, and says what the person should do next. Signed out, what it says and
 * how long it takes are the same whether or not there is an account. */
export async function helpWith(person: Person | null, answers: Answers, record: string, origin: string): Promise<string | undefined> {
	if (!mails()) return undefined;
	const topics = ticked(answers.request);
	const ask = { record, onlyThis: topics.length === 1 };
	const behind = (work: Promise<unknown>) => waitUntil(work.catch(problem => console.error('Help with a support form failed', problem)));
	if (topics.includes(EMAIL_CHANGE)) {
		const email = clean(answers.newEmail);
		if (!plainEmail(email)) return undefined;
		const step = firstStep(!!person, !!person && can(person.role, 'approvals'));
		if (person) {
			const change = { ...ask, person, email, proven: false };
			const sent = step === 'address' ? await toNew(change, origin) : await toAccount(change, origin);
			return sent ? afterChange(step, email, true) : undefined;
		}
		const theirs = clean(answers.email);
		behind(openTo(theirs).then(account => account && toAccount({ ...ask, person: account, email, proven: false }, origin)));
		return afterChange(step, theirs, false);
	}
	if (topics.includes(NO_LOGIN) && !person) {
		// The address they are trying, else the one they gave to be answered at.
		const tried = [...new Set([clean(answers.loginEmail), clean(answers.email)])].filter(Boolean);
		behind((async () => {
			const account = (await openTo(tried[0])) ?? (tried[1] ? await openTo(tried[1]) : undefined);
			const made = account && (await newCode(account.id, origin));
			if (made && (await mailCode(account.email, made))) await settle(ask, 'In progress');
		})());
		return afterNoLogin(tried);
	}
	return undefined;
}

type Row = { person_id: string; email: string; step: Step; proven: boolean; record: string; only_this: boolean; used_at: string | null };
/** What a link is for, for the page it opens. Changes nothing. */
export async function lookAt(token: string): Promise<{ email: string; step: Step; done: boolean } | undefined> {
	const [row] = await sql()<Row[]>`select email, step, used_at from portal.email_confirms where token_hash = ${await hash(token)} and expires_at > now()`;
	return row && { email: row.email, step: row.step, done: !!row.used_at };
}

/** Takes someone's word from a link. Each link works once. */
export async function confirm(token: string, origin: string): Promise<{ email: string; step: Step } | undefined> {
	const [row] = await sql()<Row[]>`
		update portal.email_confirms set used_at = now() where token_hash = ${await hash(token)} and used_at is null and expires_at > now()
		returning person_id, email, step, proven, record, only_this`;
	if (!row) return undefined;
	const [person] = await sql()<Account[]>`select id, name, email, role, unlisted from portal.people where id = ${row.person_id}`;
	if (!person || !maySignIn(person)) return undefined;
	const change = { person, email: row.email, record: row.record, onlyThis: row.only_this, proven: row.proven || row.step === 'account' };
	if (row.step === 'account') {
		if (await toNew(change, origin)) return row;
		// Nothing went out, so the link can be tried again.
		await sql()`update portal.email_confirms set used_at = null where token_hash = ${await hash(token)}`;
		throw new Error('The link to a new sign-in email could not be sent');
	}
	// Someone may have been given the address since the link was sent.
	const holder = await accountOf(row.email);
	if (holder && holder.id !== person.id) return undefined;
	const [added] = await sql()`insert into portal.sign_in_emails (email, person_id) values (${row.email}, ${person.id}) on conflict (email) do nothing returning 1`;
	if (!added && !holder) return undefined;
	// Mail follows them too, unless they chose an address for it.
	await sql()`update portal.people set "contactEmail" = ${row.email} where id = ${person.id} and coalesce("contactEmail", '') = ''`;
	await Promise.all([settle(change, 'Done'), change.proven || send(person.email, changedMail(person.name, row.email))]);
	return row;
}
