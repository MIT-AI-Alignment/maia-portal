// What Atlas posts in #organizers-updates: each Biweekly Brief (pulse.ts) and each session added to a project with
// invitations, which is what Add session on a project's page makes. A project update (updates.ts) goes to the channel of the
// area it is about, or the project's own. Changing one changes its message, and deleting a session or an update
// says so there. New posts, polls and sets of forecasts in the Forum go to #team-forum the same way. Sending is in server/portal/updatesChannel.ts.
import { ALL_MEMBERS } from './events.ts';
import { isMeeting } from './meetings.ts';
import { MEETINGS_OPEN } from './opening.ts';
import { shortDay, when } from './format.ts';
import { heartButton, updateKey } from './hearts.ts';
import { isExample, type Database, type Person, type Poll, type Post, type PortalEvent, type Project, type ProjectUpdate, type Pulse, type SlackChannel } from './model.ts';
import { areaOf, channelFor } from './projects.ts';
import { pulseName } from './pulse.ts';
import { closing, inRound, type Round } from './rounds.ts';
import { newsKey } from './updates.ts';
import { DID, NEXT, updateParts } from './updateText.ts';

/** The channel, by its id, so renaming it changes nothing. */
export const ORGANIZERS_UPDATES = 'C0D0EM96WAU';
/** Private, for the people who look after the Forum: its news, and the feedback on sets of forecasts (feedback.ts). */
export const TEAM_FORUM = { id: 'C0CV3NJPP7F', name: 'team-forum' };

type Block = { type: string } & Record<string, unknown>;
export type Message = { text: string; blocks: Block[] };

/** The channel is for organizers, so a project or event only exec can see stays out of it. */
const open = (project: Project | undefined): project is Project => !!project && !isExample(project.id) && project.status === 'active' && project.visibility !== 'exec' && project.visibility !== 'private';
const isSession = (event: PortalEvent) => event.invite === true && !!event.projectId && event.projectId !== ALL_MEMBERS && event.audience !== 'exec' && !isExample(event.id) && (MEETINGS_OPEN || !isMeeting(event));

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// `verbatim` keeps Slack from turning names in what people wrote into mentions. A block holds 3,000 characters.
const words = (text: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: text.slice(0, 3000), verbatim: true } });
const plain = (text: string): Block => ({ type: 'section', text: { type: 'plain_text', text: text.slice(0, 3000), emoji: true } });
const foot = (on: string, count: number, action: string, url: string, hearts: boolean): Block =>
	({ type: 'actions', block_id: 'r0', elements: [...(hearts ? [heartButton(on, count)] : []), { type: 'button', text: { type: 'plain_text', text: action }, action_id: 'open:0:0', url }] });

type Look = { origin: string; hearts: boolean; count?: number };

export function briefMessage(project: Project, item: Pulse, author: string | undefined, { origin, hearts, count = 0 }: Look): Message {
	const { words: said, did, next } = updateParts(item.text);
	const head = `*${escaped(project.name)}* Biweekly Brief, ${pulseName(item)}${author ? `, by ${escaped(author)}` : ''}`;
	const list = (title: string, items: string[]) => (items.length ? [words(`*${title}*`), plain(items.map(one => `• ${one}`).join('\n'))] : []);
	return {
		text: head.replace(/\*/g, ''),
		blocks: [words(head), ...(said ? [plain(said)] : []), ...list(DID, did), ...list(NEXT, next),
			foot(updateKey(project.id, item.due), count, 'Open project', `${origin}/portal/projects/${encodeURIComponent(project.id)}/#status`, hearts)]
	};
}

const newsHead = (project: Project, item: ProjectUpdate) => `*${escaped(project.name)}* ${item.part ? `${areaOf(project, item.part)?.name.toLowerCase() ?? ''} update`.trim() : 'update'}`;
export function newsMessage(project: Project, item: ProjectUpdate, author: string | undefined, { origin, hearts, count = 0 }: Look): Message {
	const head = `${newsHead(project, item)}${author ? `, by ${escaped(author)}` : ''}`;
	return {
		text: `${head.replace(/\*/g, '')}: ${escaped(item.text)}`,
		blocks: [words(head), plain(item.text), foot(newsKey(project, item), count, 'Open project', `${origin}/portal/projects/${encodeURIComponent(project.id)}/#updates`, hearts)]
	};
}
export function deletedMessage(project: Project, item: ProjectUpdate): Message {
	const text = `${newsHead(project, item).replace(/\*/g, '')} deleted`;
	return { text, blocks: [words(text)] };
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

const forumNews = (head: string, title: string, more: string, action: string, url: string): Message => ({
	text: `${head}: ${escaped(title)}`,
	blocks: [words(`${head}\n*${escaped(title)}*`), ...(more ? [plain(more)] : []), { type: 'actions', block_id: 'r0', elements: [{ type: 'button', text: { type: 'plain_text', text: action }, action_id: 'open:0:0', url }] }]
});
const by = (author: string | undefined) => (author ? ` by ${escaped(author)}` : '');
export const postMessage = (post: Post, author: string | undefined, { origin }: Look): Message =>
	forumNews(`New Forum post${by(author)}`, post.title, (post.paragraphs[0] ?? '').slice(0, 300), 'Open post', `${origin}/portal/forum/${encodeURIComponent(post.id)}/`);
export const pollMessage = (poll: Poll, author: string | undefined, { origin }: Look): Message =>
	forumNews(`New poll${by(author)}`, poll.title, [poll.detail, ...poll.options.map(option => `• ${option}`), poll.closes && `Closes ${shortDay(poll.closes)}`].filter(Boolean).join('\n'), 'Open poll', `${origin}/portal/forum/?tab=polls`);
/** A set comes in with a deploy and not from a page, so Atlas's ten-minute run looks for one that is open and was not posted. */
export const setChange = (round: Round, questions: Database['questions']): Change => ({
	on: setKey(round), isNew: true, channel: TEAM_FORUM,
	draw: ({ origin }) => forumNews('New forecast set', round.name, `${inRound(questions, round.id).length} questions, closes ${closing(round)}`, 'Open forecasts', `${origin}/portal/forum/?tab=forecasts&set=${encodeURIComponent(round.id)}`)
});
export const setKey = (round: Round) => `forum:set:${round.id}`;

/** One message to post, or to change if it was posted. `on` is what its heart button carries, and the key it is kept under. */
export type Change = { on: string; isNew: boolean; /** Where a new one goes, and what that channel is called. */ channel: SlackChannel & { id: string }; draw: (look: Look) => Message };
const EVERYONE = { id: ORGANIZERS_UPDATES, name: 'organizers-updates' };

/** New posts and polls. An edited post changes its message, and a poll that is taken back says so there. */
function forumChanges(before: Forum, after: Forum, name: (id: string) => string | undefined): Change[] {
	const posts = before.posts === after.posts ? [] : after.posts.filter(post => !isExample(post.authorId)).flatMap((post): Change[] => {
		const was = before.posts.find(one => one.id === post.id);
		return was === post || (was?.title === post.title && was.paragraphs[0] === post.paragraphs[0]) ? [] : [{ on: `forum:post:${post.id}`, isNew: !was, channel: TEAM_FORUM, draw: look => postMessage(post, name(post.authorId), look) }];
	});
	if (before.polls === after.polls) return posts;
	const polls = after.polls.filter(poll => !isExample(poll.authorId) && !before.polls.some(one => one.id === poll.id))
		.map((poll): Change => ({ on: `forum:poll:${poll.id}`, isNew: true, channel: TEAM_FORUM, draw: look => pollMessage(poll, name(poll.authorId), look) }));
	const gone = before.polls.filter(poll => !after.polls.some(one => one.id === poll.id)).map((poll): Change => {
		const text = `Poll deleted: ${escaped(poll.title)}`;
		return { on: `forum:poll:${poll.id}`, isNew: false, channel: TEAM_FORUM, draw: () => ({ text, blocks: [words(text)] }) };
	});
	return [...posts, ...polls, ...gone];
}
type Forum = Pick<Database, 'posts' | 'polls'>;

/** What a change to the portal means for the channels. */
export function channelChanges(before: Pick<Database, 'projects' | 'events'> & Forum, after: Pick<Database, 'projects' | 'events' | 'people'> & Forum): Change[] {
	const name = (id: string | undefined): Person['name'] | undefined => after.people.find(p => p.id === id)?.name;
	const briefs = after.projects.filter(open).flatMap(project => {
		const old = before.projects.find(p => p.id === project.id)?.pulse ?? [];
		if (old === project.pulse) return [];
		// A term's brief is written once for the Briefs tab, and is not news.
		return (project.pulse ?? []).filter(item => !item.term).flatMap(item => {
			const was = old.find(one => one.due === item.due);
			return was?.text === item.text ? [] : [{ on: updateKey(project.id, item.due), isNew: !was, channel: EVERYONE, draw: (look: Look) => briefMessage(project, item, name(item.by), look) }];
		});
	});
	// A team's channel hears about its own project whoever can see it.
	const news = after.projects.filter(project => project.status === 'active' && !isExample(project.id)).flatMap((project): Change[] => {
		const old = before.projects.find(p => p.id === project.id)?.updates ?? [], now = project.updates ?? [];
		if (old === now) return [];
		const change = (item: ProjectUpdate, isNew: boolean, draw: Change['draw']): Change[] => {
			const channel = channelFor(project, item.part);
			return isExample(item.by) || !channel?.id ? [] : [{ on: newsKey(project, item), isNew, channel: { ...channel, id: channel.id }, draw }];
		};
		return [
			...now.flatMap(item => {
				const was = old.find(one => one.id === item.id);
				return was?.text === item.text ? [] : change(item, !was, look => newsMessage(project, item, name(item.by), look));
			}),
			...old.filter(item => !now.some(one => one.id === item.id)).flatMap(item => change(item, false, () => deletedMessage(project, item)))
		];
	});
	const updates = [...briefs, ...news, ...forumChanges(before, after, name)];
	if (before.events === after.events) return updates;
	const project = (event: PortalEvent) => after.projects.find(p => p.id === event.projectId);
	const had = new Map(before.events.map(event => [event.id, event]));
	const has = new Set(after.events.map(event => event.id));
	const sessions = after.events.flatMap(event => {
		const [was, of] = [had.get(event.id), project(event)];
		if (was === event || !open(of) || !isSession(event)) return [];
		if (was && (['title', 'start', 'end', 'location', 'description', 'projectId'] as const).every(field => was[field] === event[field])) return [];
		return [{ on: `event:${event.id}`, isNew: !was, channel: EVERYONE, draw: (look: Look) => sessionMessage(of, event, name(event.createdBy), look) }];
	});
	const gone = before.events.flatMap(event => {
		const of = project(event);
		return has.has(event.id) || !open(of) || !isSession(event) ? [] : [{ on: `event:${event.id}`, isNew: false, channel: EVERYONE, draw: () => cancelledMessage(of, event) }];
	});
	return [...updates, ...sessions, ...gone];
}
