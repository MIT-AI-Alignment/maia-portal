// One change by one person: the action is run against the real database with every other writer held off, and
// saved. The portal's pages send changes here through api/act, and Atlas does when someone presses a button in
// Slack (atlas.ts).
import { ACTIONS, ids, type Ctx } from '../../portal/actions.ts';
import { isExample, type Database, type PortalEvent } from '../../portal/model.ts';
import { save, transact } from './db.ts';
import { view } from './view.ts';
import { merge, world } from './worlds.ts';
import { grantAccess } from './access.ts';
import { pushAttendance } from './aisfAttendance.ts';
import { pushFacilitatorFeedback } from './aisfReview.ts';
import { pushReview } from './sync.ts';
import { sendInvites } from './invites.ts';
import { waitUntil } from './later.ts';
import { postFeedback } from './feedback.ts';
import { syncLuma } from './luma.ts';
import { postUpdates } from './updatesChannel.ts';
import { syncChanged } from './projectDocs.ts';

let marks: Promise<unknown> = Promise.resolve();

/** Why a change was not made, with the HTTP status that says so. */
export class Refused extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

/** Makes the change and gives back the person's view of the result, and whether anything changed. `looking`: see view.ts. */
export async function perform(personId: string, name: string, args: unknown[], nonce: string, looking = false): Promise<{ state: Database; changed: boolean }> {
	if (!Object.hasOwn(ACTIONS, name) || !Array.isArray(args) || !/^[a-z0-9]{8}$/.test(nonce ?? '')) throw new Refused(400, 'Bad request');
	const action = ACTIONS[name as keyof typeof ACTIONS] as (ctx: Ctx, ...args: unknown[]) => Database | string | void;

	let grant: [Database, Database] | undefined;
	let attendance: { d: Database; byName: string } | undefined;
	let feedback: Database | undefined;
	let review: Database | undefined;
	let left: Database | undefined;
	const done = await transact(async (tx, d) => {
		const me = d.people.find(p => p.id === personId);
		if (!me) throw new Refused(401, 'Sign in again');
		// The action runs on this person's side of the database only, and can change nothing else (worlds.ts).
		const examples = isExample(me.id);
		let out: Database | string | void;
		try {
			out = action({ d: world(d, examples), me, uid: ids(nonce), now: () => new Date().toISOString() }, ...args);
		} catch {
			throw new Refused(400, 'Bad request');
		}
		if (typeof out === 'string') throw new Refused(409, out);
		if (!out) return { state: view(d, me, looking), changed: false };
		const next = merge(d, out, examples);
		await save(tx, d, next);
		// Example people are never added to MAIA's real Slack channels.
		if (!examples) grant = [d, next];
		if (!examples && name === 'setRegister') attendance = { d: next, byName: me.name };
		if (!examples && (name === 'giveContext' || name === 'rankFellows')) feedback = next;
		if (!examples && (name === 'weighIn' || name === 'decideMembership' || name === 'stageMembership')) review = next;
		if (!examples && name === 'leaveFeedback') left = next;
		return { state: view(next, next.people.find(p => p.id === personId) ?? me, looking), changed: true };
	});
	// Once the change is saved: anyone it added to a project is added to that project's Slack channel.
	// Both happen after the page is answered, so a slow Slack or Airtable never holds up the save.
	if (grant) waitUntil(grantAccess(...grant));
	// An AISF attendance mark goes to Airtable's Attendance register, the source of truth (aisfAttendance.ts).
	// Marks are sent one after another, in the order they were made, so a quick change of mind ends up right.
	if (attendance) {
		const { d, byName } = attendance;
		marks = marks.then(() => pushAttendance(d, String(args[0]), Number(args[1]), byName)).catch(() => undefined);
		waitUntil(marks);
	}
	// A facilitator's feedback on an applicant goes to the Membership Applications table exec decide in
	// (aisfReview.ts), and a new ranking can change several, after the page is answered: a slow or failed write never holds up the save.
	if (feedback) waitUntil(pushFacilitatorFeedback(feedback, name === 'giveContext' ? String(args[0]) : undefined));
	// An exec's review goes to their own columns of the same table, and a final decision to its Decision column (sync.ts), the same way.
	if (review) waitUntil(pushReview(review, String(args[0])));
	// Calendar invitations, updates and cancellations for sessions marked to send them, once the change is saved.
	if (grant) waitUntil(sendInvites(...grant));
	// A member meeting gets its Luma event, which is changed and cancelled with it.
	if (grant) waitUntil(syncLuma(...grant));
	// A brief or a session goes to #organizers-updates, and a project update to its team's channel, and a Forum post or poll to #team-forum.
	if (grant) waitUntil(postUpdates(...grant));
	// Briefs and updates go into the project's Google Doc too.
	if (grant) waitUntil(syncChanged(...grant));
	// Feedback goes to the Slack channel of what it is about (postedIn). The event is the one api/act read from the calendar.
	if (left) waitUntil(postFeedback(left, left.feedback[0], left.events.find(e => e.id === left!.feedback[0].eventId) ?? (args[0] as { event?: PortalEvent }).event));
	return done;
}
