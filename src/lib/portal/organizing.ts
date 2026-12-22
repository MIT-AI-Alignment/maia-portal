// What Atlas writes when someone sends the organizing interest form ("Help with MAIA", portalForms.ts): the message
// that opens their conversation with exec, and the email sent when they are not on Slack. Sending is in
// server/portal/organizing.ts.
import { escaped } from './execNotes.ts';
import { NOT_SURE, ticked, type Answers } from './portalForms.ts';

/** Slack opens a group DM with at most eight people besides whoever opens it, which here is Atlas. */
export const GROUP_DM = 8;

type Block = Record<string, unknown>;
const first = (name: string) => name.trim().split(/\s+/)[0];
/** What they ticked, or that they are not sure yet when that is all they said. */
const waysOf = (answers: Answers) => ticked(answers.ways).filter(way => way !== NOT_SURE).join(', ') || (answers.projects || answers.idea?.trim() ? '' : 'Not sure yet');

/** Whether they want a call. Not asked of someone who does not want to organize. */
const callOf = (answers: Answers) => (answers.organizer === 'No' ? '' : answers.call ?? '');

/** As a quote. Slack takes 3,000 characters in one block, so a longer answer is cut; the whole of it is in Airtable. */
function quoted(note: string): string {
	const shown = (words: string) => words.split('\n').map(line => `> ${escaped(line)}`).join('\n');
	let most = note.length;
	while (shown(note.slice(0, most)).length > 2900) most = Math.floor(most * 0.9);
	return shown(most < note.length ? `${note.slice(0, most).trimEnd()}…` : note);
}

/** The first message. `slack` is their account, `about` what they are in MAIA ("Fellow, Class of 2029"), and `link` the page of a project by name. */
export function opening(person: { name: string; slack: string; about: string }, answers: Answers, link: (project: string) => string | undefined): { text: string; blocks: Block[] } {
	const projects = ticked(answers.projects).map(name => (link(name) ? `<${link(name)}|${escaped(name)}>` : escaped(name)));
	const note = (answers.note ?? '').trim();
	const idea = (answers.idea ?? '').trim();
	const ways = waysOf(answers);
	const lines = [
		...(ways ? [`*Wants to help with:* ${escaped(ways)}`] : []),
		...(projects.length ? [`*Current projects:* ${projects.join(', ')}`] : []),
		`*Interested in becoming an organizer:* ${escaped(answers.organizer)}`,
		...(callOf(answers) ? [`*Interested in a call about organizing:* ${escaped(callOf(answers))}`] : [])
	];
	const section = (words: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: words } });
	return {
		text: `${escaped(person.name)} wants to help with MAIA.`,
		blocks: [
			section(`Hi <@${person.slack}>, thanks for offering to help with MAIA! Everyone on exec is in this conversation, so you can talk to them here.`),
			section(lines.join('\n')),
			...(idea ? [section('*Their own project idea:*'), section(quoted(idea))] : []),
			...(note ? [section('*For exec to know:*'), section(quoted(note))] : []),
			...(person.about ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: `${escaped(person.name)}: ${escaped(person.about)}` }] }] : [])
		]
	};
}

/** The email that starts the conversation instead, to them with exec@ copied. */
export function openingEmail(name: string, answers: Answers): { subject: string; text: string } {
	const said = [
		['Wants to help with', waysOf(answers)], ['Current projects', ticked(answers.projects).join(', ')], ['Interested in becoming an organizer', answers.organizer],
		['Interested in a call about organizing', callOf(answers)],
		['Your own project idea', (answers.idea ?? '').trim()], ['For exec to know', (answers.note ?? '').trim()]
	];
	return {
		subject: '[MAIA Portal] Helping with MAIA',
		text: [
			`Hi ${first(name)},`,
			"Thanks for offering to help with MAIA! Exec are copied on this email, so reply here to talk to them.",
			`This is what you sent:\n\n${said.filter(([, words]) => words).map(([label, words]) => `${label}: ${words}`).join('\n')}`,
			'MAIA exec'
		].join('\n\n')
	};
}

/** The private channel used when a group DM cannot hold everyone. Never starts with exec, which would let Atlas answer there as in exec's own channel (askAtlas.ts). */
export const channelName = (name: string, again = '') =>
	['organizing', name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50), again.toLowerCase()].filter(Boolean).join('-');
