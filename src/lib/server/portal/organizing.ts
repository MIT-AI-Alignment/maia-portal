// Someone offered to help with MAIA (the form `organizing`): Atlas opens a private conversation between them and all
// of exec, starting with their answers, so they can talk there. A group DM (scope mpim:write), or a private channel
// (groups:write) when exec are too many for one or Atlas lacks that scope. Someone with no Slack account is emailed
// from exec@ with exec@ copied. The answers are in Airtable before any of this (forms.ts), and the row says how the
// person was reached. PORTAL_ONLY alone does not hold this back: the person asked to be put in touch, and it goes only to
// them and exec. But someone who can only sign in (gate.ts) is not written to, so exec are told to reach out themselves.
import { env } from '$env/dynamic/private';
import { roleLabel, standing, type Person, type Project } from '$lib/portal/model';
import { helpable, type Answers } from '$lib/portal/portalForms';
import { studiesLine } from '$lib/portal/studies';
import { GROUP_DM, channelName, opening, openingEmail } from '$lib/portal/organizing';
import { alert } from './atlas';
import { sql } from './db';
import { noteReached } from './forms';
import { slackIdOf } from './slackPeople';
import { reachedEarly } from './gate';

export const EXEC_EMAIL = 'exec@mitaialignment.org';
type Listed = Pick<Project, 'id' | 'name' | 'status' | 'tool' | 'visibility'>;

export const projectsNow = async (): Promise<Listed[]> => [...await sql()<Listed[]>`select id, name, status, tool, visibility from portal.projects`];

/** Slack accounts of everyone on exec now: not on leave, not graduated. */
async function execAccounts(): Promise<string[]> {
	const exec = await sql()<{ id: string }[]>`
		select id from portal.people where role = 'exec' and active is not false and alum is not true and unlisted is not true and id not like 'example-%'`;
	const found = await Promise.all(exec.map(person => slackIdOf(person.id).catch(() => undefined)));
	const missing = exec.filter((_, i) => !found[i]).map(person => person.id);
	if (missing.length) console.error('No Slack account known for exec', missing.join(', '));
	return found.filter((id): id is string => !!id);
}

type Answer = { ok: boolean; error?: string; channel?: { id: string } | string };
async function slack(method: string, body: Record<string, string>): Promise<Answer> {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return response.json();
}
const idIn = (answer: Answer) => (typeof answer.channel === 'object' ? answer.channel.id : undefined);
const must = (answer: Answer, what: string) => { if (!answer.ok) throw new Error(`Slack refused ${what}: ${answer.error}`); return answer; };

/** The conversation between these people and Atlas, opened if there is none. The same people get the same group DM again. */
async function room(people: string[], name: string, record: string): Promise<string> {
	if (people.length === 1) return people[0];
	if (people.length <= GROUP_DM) {
		const group = await slack('conversations.open', { users: people.join(',') });
		if (group.ok) return idIn(group)!;
		if (group.error !== 'missing_scope') throw new Error(`Slack refused a group DM: ${group.error}`);
	}
	let made = await slack('conversations.create', { name: channelName(name), is_private: 'true' });
	if (made.error === 'name_taken') made = await slack('conversations.create', { name: channelName(name, record.slice(-5)), is_private: 'true' });
	const id = idIn(must(made, 'a private channel'))!;
	must(await slack('conversations.invite', { channel: id, users: people.join(',') }), 'an invitation');
	return id;
}

async function onSlack(person: Person, answers: Answers, projects: Listed[], record: string): Promise<string | undefined> {
	if (!env.ATLAS_SLACK_TOKEN) return;
	const theirs = await slackIdOf(person.id).catch(() => undefined);
	if (!theirs) return;
	const exec = await execAccounts();
	if (!exec.length) return;
	const channel = await room([...new Set([theirs, ...exec])], person.name, record);
	const origin = (env.PORTAL_ORIGIN || 'https://portal.mitaialignment.org').replace(/\/$/, '');
	const link = (name: string) => { const project = helpable(projects).find(one => one.name === name); return project && `${origin}/portal/projects/${project.id}/`; };
	const about = [roleLabel(person.role, standing(person)), studiesLine(person)].filter(Boolean).join(', ');
	const { text, blocks } = opening({ name: person.name, slack: theirs, about }, answers, link);
	const posted = must(await slack('chat.postMessage', { channel, text, blocks: JSON.stringify(blocks), unfurl_links: 'false' }), 'the first message');
	return `https://mitaialignment.slack.com/archives/${typeof posted.channel === 'string' ? posted.channel : channel}`;
}

async function byEmail(person: Person, answers: Answers): Promise<boolean> {
	const to = person.contactEmail || person.email;
	if (!env.RESEND_API_KEY || !env.PORTAL_MAIL_FROM || !to) return false;
	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: `MAIA exec <${EXEC_EMAIL}>`, to, cc: EXEC_EMAIL, reply_to: EXEC_EMAIL, ...openingEmail(person.name, answers) }),
		signal: AbortSignal.timeout(8000)
	});
	if (!response.ok) console.error('The email to someone offering to help failed', response.status);
	return response.ok;
}

/** Puts them in touch with exec, and says how. Undefined when neither way worked: the row then still says Not Yet, and whoever ATLAS_ALERT names is told. */
export async function introduce(person: Person, answers: Answers, projects: Listed[], record: string): Promise<'Slack' | 'Email' | undefined> {
	const may = reachedEarly(person.id);
	const conversation = !may ? undefined : await onSlack(person, answers, projects, record).catch(problem => (console.error('A conversation with exec could not be opened', problem), undefined));
	const how = conversation ? 'Slack' : may && (await byEmail(person, answers).catch(() => false)) ? 'Email' : undefined;
	if (how) await noteReached(record, how, conversation).catch(problem => console.error('An organizing interest row was not updated', problem));
	else await alert(`${person.name} sent the Help with MAIA form, and Atlas could not put them in touch with exec. Their answers are in Organizing Interest in MAIA Operations 2026-27.`).catch(() => {});
	return how;
}
