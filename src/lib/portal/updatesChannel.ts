// What Atlas posts in #organizers-updates: each project update (pulse.ts) and each session added to a project with
// invitations, which is what Add session on a project's page makes. Changing one changes its message, and deleting a session
// says so there. Sending is in server/portal/updatesChannel.ts.
import { ALL_MEMBERS } from './events.ts';
import { when } from './format.ts';
import { heartButton, updateKey } from './hearts.ts';
import { isExample, type Database, type Person, type PortalEvent, type Project, type Pulse } from './model.ts';
import { pulseName } from './pulse.ts';
import { DID, NEXT, updateParts } from './updateText.ts';

/** The channel, by its id, so renaming it changes nothing. */
export const ORGANIZERS_UPDATES = 'C0D0EM96WAU';

type Block = { type: string } & Record<string, unknown>;
export type Message = { text: string; blocks: Block[] };

/** The channel is for organizers, so a project or event only exec can see stays out of it. */
const open = (project: Project | undefined): project is Project => !!project && !isExample(project.id) && project.status === 'active' && project.visibility !== 'exec' && project.visibility !== 'private';
const isSession = (event: PortalEvent) => event.invite === true && !!event.projectId && event.projectId !== ALL_MEMBERS && event.audience !== 'exec' && !isExample(event.id);

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// `verbatim` keeps Slack from turning names in what people wrote into mentions. A block holds 3,000 characters.
const words = (text: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: text.slice(0, 3000), verbatim: true } });
const plain = (text: string): Block => ({ type: 'section', text: { type: 'plain_text', text: text.slice(0, 3000), emoji: true } });
const foot = (on: string, count: number, action: string, url: string, hearts: boolean): Block =>
	({ type: 'actions', block_id: 'r0', elements: [...(hearts ? [heartButton(on, count)] : []), { type: 'button', text: { type: 'plain_text', text: action }, action_id: 'open:0:0', url }] });

type Look = { origin: string; hearts: boolean; count?: number };

export function updateMessage(project: Project, item: Pulse, author: string | undefined, { origin, hearts, count = 0 }: Look): Message {
	const { words: said, did, next } = updateParts(item.text);
	const head = `*${escaped(project.name)}* update, ${pulseName(item)}${author ? `, by ${escaped(author)}` : ''}`;
	const list = (title: string, items: string[]) => (items.length ? [words(`*${title}*`), plain(items.map(one => `• ${one}`).join('\n'))] : []);
	return {
		text: head.replace(/\*/g, ''),
		blocks: [words(head), ...(said ? [plain(said)] : []), ...list(DID, did), ...list(NEXT, next),
			foot(updateKey(project.id, item.due), count, 'Open project', `${origin}/portal/projects/${encodeURIComponent(project.id)}/#status`, hearts)]
	};
}

export function sessionMessage(project: Project, event: PortalEvent, author: string | undefined, { origin, hearts, count = 0 }: Look): Message {
	const head = `*${escaped(project.name)}* session${author ? `, added by ${escaped(author)}` : ''}`;
	const about = [event.title, when(event.start, event.end), event.location].filter(Boolean).join('\n');
	return {
		text: `${head.replace(/\*/g, '')}: ${escaped(event.title)}, ${when(event.start, event.end)}`,
		blocks: [words(head), plain(about), ...(event.description ? [plain(event.description)] : []),
			foot(`event:${event.id}`, count, 'Open project', `${origin}/portal/projects/${encodeURIComponent(project.id)}/`, hearts)]
	};
}

export function cancelledMessage(project: Project, event: PortalEvent): Message {
	const text = `${escaped(project.name)} session cancelled: ${escaped(event.title)}, ${when(event.start, event.end)}`;
	return { text, blocks: [words(text)] };
}

/** One message to post, or to change if it was posted. `on` is what its heart button carries, and the key it is kept under. */
export type Change = { on: string; isNew: boolean; draw: (look: Look) => Message };

/** What a change to the portal means for the channel. */
export function channelChanges(before: Pick<Database, 'projects' | 'events'>, after: Pick<Database, 'projects' | 'events' | 'people'>): Change[] {
	const name = (id: string | undefined): Person['name'] | undefined => after.people.find(p => p.id === id)?.name;
	const updates = after.projects.filter(open).flatMap(project => {
		const old = before.projects.find(p => p.id === project.id)?.pulse ?? [];
		if (old === project.pulse) return [];
		// A term's recap is written once for the Updates tab, and is not news.
		return (project.pulse ?? []).filter(item => !item.term).flatMap(item => {
			const was = old.find(one => one.due === item.due);
			return was?.text === item.text ? [] : [{ on: updateKey(project.id, item.due), isNew: !was, draw: (look: Look) => updateMessage(project, item, name(item.by), look) }];
		});
	});
	if (before.events === after.events) return updates;
	const project = (event: PortalEvent) => after.projects.find(p => p.id === event.projectId);
	const had = new Map(before.events.map(event => [event.id, event]));
	const has = new Set(after.events.map(event => event.id));
	const sessions = after.events.flatMap(event => {
		const [was, of] = [had.get(event.id), project(event)];
		if (was === event || !open(of) || !isSession(event)) return [];
		if (was && (['title', 'start', 'end', 'location', 'description', 'projectId'] as const).every(field => was[field] === event[field])) return [];
		return [{ on: `event:${event.id}`, isNew: !was, draw: (look: Look) => sessionMessage(of, event, name(event.createdBy), look) }];
	});
	const gone = before.events.flatMap(event => {
		const of = project(event);
		return has.has(event.id) || !open(of) || !isSession(event) ? [] : [{ on: `event:${event.id}`, isNew: false, draw: () => cancelledMessage(of, event) }];
	});
	return [...updates, ...sessions, ...gone];
}
