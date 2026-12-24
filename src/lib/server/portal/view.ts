// What one signed-in person is sent. The browser holds a copy of the database, so
// anything they may not see has to be removed here rather than hidden by a page.
import { can, directsAisf, isExample, mayAnswer, runsOperations } from '../../portal/model.ts';
import { curators, realMeetings, world } from './worlds.ts';
import { canSee } from '../../portal/actions.ts';
import { canSeeProject, listsProject, onProject, pagesFor } from '../../portal/projects.ts';
import { readsFeedback } from '../../portal/feedback.ts';
import { withoutMeetings } from '../../portal/meetings.ts';
import { insider, meetingsOpen } from '../../portal/opening.ts';
import { statusShown } from '../../portal/memberApps.ts';
import { ownProjects } from '../../portal/history.ts';
import { heartsFor } from '../../portal/hearts.ts';
import { sealed } from '../../portal/rounds.ts';
import type { Database, Person } from '../../portal/model.ts';

export const EMPTY: Database = {
	people: [], events: [], rsvps: {}, checkins: {}, hearts: {}, posts: [], annotations: [], comments: [], questions: [],
	forecasts: [], polls: [], thanks: [], cohorts: [], applications: [], forms: [], register: [], standouts: [], reflections: [], switches: [], membership: [],
	projects: [], rounds: [], meetings: [], feedback: [], features: []
};

/** `looking`: an exec signed in as themselves is using View as. `asking`: Atlas is looking something up for them, on the server. */
export function view(all: Database, me: Person, looking = false, asking = false): Database {
	// Real accounts and example accounts never see each other's records (worlds.ts), but an exec keeps the real
	// member meetings, and the profile of whoever curated a forecast set, when they switch to an example account.
	const d = withoutMeetings(world(all, isExample(me.id)), me);
	const member = can(me.role, 'directory');
	const organizer = can(me.role, 'register');
	const exec = can(me.role, 'approvals');
	const director = directsAisf(d, me);
	const operations = runsOperations(me);
	const myCohorts = new Set(d.cohorts.filter(c => c.facilitatorIds.includes(me.id)).map(c => c.id));
	const cohortOf = new Map(d.people.map(p => [p.id, p.cohortId]));
	const applicant = new Map(d.people.map(p => [p.id, p]));
	const facilitators = new Set(d.cohorts.find(c => c.id === me.cohortId)?.facilitatorIds ?? []);
	const mine = <T extends { personId: string }>(list: T[]) => list.filter(item => item.personId === me.id);

	const thanks = d.thanks.filter(t => t.toId === me.id || t.fromId === me.id);
	const feedback = d.feedback.filter(item => readsFeedback(d, item, me));
	const hearts = heartsFor(d.hearts, thanks, feedback);

	return {
		...d,
		// Which thank-yous and feedback there are is told only to whoever is sent them, so their hearts are too.
		// Hearts on logged work and on updates go to whoever is sent those.
		hearts: hearts && (insider(me) ? hearts : Object.fromEntries(Object.entries(hearts).filter(([on]) => !/^(log|news):/.test(on) || d.projects.some(p => (on.startsWith(`log:${p.id}/`) || on.startsWith(`news:${p.id}/`)) && canSeeProject(p, me))))),
		// A poll goes to the people it is for, whoever asked it and exec. Everyone's answers but your own are sent without names.
		polls: d.polls.filter(p => mayAnswer(p, me) || p.authorId === me.id || exec).map(p => ({
			...p,
			votes: Object.fromEntries(Object.entries(p.votes).map(([id, option], index) => [id === me.id ? id : `answer-${index}`, option]))
		})),
		// Others' forecasts are sent without what they said, and so are the person's own to an exec looking through their account.
		forecasts: sealed(d.questions, d.forecasts, looking && !isExample(me.id) ? '' : me.id),
		// Thanks go to whoever they are for, without the sender's name unless the sender added it, and to whoever sent them.
		thanks: thanks.map(t => (t.fromId === me.id || t.named ? t : { ...t, fromId: '' })),
		// A cohort's Slack channels: its facilitators and whoever directs AISF get both, its fellows the cohort's own.
		cohorts: d.cohorts.map(c => {
			if (!c.channels || director || exec || c.facilitatorIds.includes(me.id)) return c;
			return { ...c, channels: c.id === me.cohortId && c.channels.cohort ? { cohort: c.channels.cohort } : undefined };
		}),
		// Fellows see names, plus contact details for their own facilitators. Card status is for execs.
		people: [...d.people, ...(looking && isExample(me.id) ? curators(all) : [])].map(p => {
			// Whoever applied for membership is not told how it stands, only, once they are a member, that nothing is still open (setup.ts).
			if (p.id === me.id && !exec) {
				const { applied: _applied, ...own } = p;
				const asked = d.membership.filter(m => m.personId === me.id).map(m => statusShown(m, me));
				if (me.role === 'member' && !asked.includes('pending') && (!asked.length || asked.includes('approved'))) own.confirmed = true;
				p = own;
			}
			// Whoever is not sent projects still has the ones they were on in their own history, by name.
			if (p.id === me.id && !insider(me)) return { ...p, wasOn: ownProjects(d, me).map(({ log: _log, live: _live, ...line }) => line) };
			if (p.id === me.id) return p;
			// No page shows anyone else's phone number, so none is sent to a browser. Exec and active organizers can ask Atlas for one, in a direct message.
			const phone = asking && insider(me) ? p.phone : undefined;
			if (exec) return { ...p, phone };
			// Notification settings and the topics someone picked are for the person and exec, and an earlier membership outcome for exec; what someone cannot eat, for Operations too.
			const { card: _card, phone: _phone, channelsOff: _channelsOff, dismissed: _dismissed, inviteEmail: _invite, applied: _applied, interests: _interests, dietary, ...open } = p;
			const kept = { ...open, ...(operations && dietary ? { dietary } : {}), ...(phone ? { phone } : {}) };
			// How someone attended in earlier terms goes, like the register, to them and to organizers.
			const rest = organizer || !kept.history ? kept : { ...kept, history: kept.history.map(({ status: _status, sessions: _sessions, weeks: _weeks, ...line }) => line) };
			return member || facilitators.has(p.id) ? rest : { ...rest, email: '', contactEmail: undefined, year: '', gradYear: undefined, gradTerm: undefined, course: '' };
		}),
		// Operations sets up every event, so is sent every one.
		events: [...d.events, ...(looking && isExample(me.id) && meetingsOpen(me) ? realMeetings(all) : [])].filter(event => operations || canSee(event.kind === 'meeting' ? 'members' : event.audience, me.role)),
		checkins: organizer ? d.checkins : Object.fromEntries(
			Object.entries(d.checkins).filter(([, people]) => people.includes(me.id)).map(([id]) => [id, [me.id]])),
		applications: director ? d.applications : [],
		// Whoever directs AISF, and exec, read every form in full. A facilitator reads the forms from their own
		// cohorts' sessions; other organizers learn only that a form came in and for which session.
		forms: director || exec ? d.forms
			: organizer ? d.forms.map(f => (f.personId === me.id || myCohorts.has(f.cohortId) ? f : { ...f, takeaway: '', improve: '', vibes: undefined, session: 0, readings: 0, facilitation: 0 })) : mine(d.forms),
		register: organizer ? d.register : mine(d.register),
		standouts: organizer ? d.standouts : [],
		// Facilitators' reflections: to that cohort's facilitators, and every one to AISF directors and exec.
		reflections: director || exec ? d.reflections : organizer ? d.reflections.filter(r => r.by === me.id || myCohorts.has(r.cohortId)) : [],
		// Facilitators need to know who is visiting which session, but not why.
		switches: director ? d.switches : d.switches.flatMap(s => {
			if (s.personId === me.id) return [s];
			return organizer && s.kind === 'makeup' && s.status === 'approved' ? [{ ...s, reason: '' }] : [];
		}),
		// Exec reviews every membership application. A fellow's facilitators read the application, its
		// status and the AI-writing check, and give context of their own: never what exec said, or who.
		// An applicant is sent neither their application nor its status.
		membership: d.membership.flatMap(m => {
			if (exec) return [m];
			if (m.personId === me.id) return [];
			if (m.personId && myCohorts.has(cohortOf.get(m.personId) ?? '')) return [{ ...m, status: statusShown(m, applicant.get(m.personId)), reviews: [], airtable: m.airtable?.emailedAt ? { emailedAt: m.airtable.emailedAt } : undefined, context: (m.context ?? []).filter(c => c.by === me.id) }];
			return [];
		}),
		// Only organizers and exec are sent a project's updates, hours and logbook, Slack channel, Drive folder, links, pages and join requests, whoever is
		// on it. Everyone else is sent no projects until they open to them (opening.ts), then every live one's name, description, people and briefs.
		projects: d.projects.flatMap(project => {
			// Member applications are not a project any more: exec review them under Applications.
			if (project.tool === 'membership') return [];
			// Pages marked for leads go only to the project's leads, and to exec. Links marked for organizers go only to organizers and exec.
			if (canSeeProject(project, me)) return [{ ...project, pages: pagesFor(project, me), links: project.links.filter(link => organizer || !link.organizersOnly) }];
			// A program they took part in goes by its name alone, for their history.
			if (project.tool === 'activity') {
				if (!onProject(project, me.id) && !d.events.some(event => event.projectId === project.id && d.checkins[event.id]?.includes(me.id))) return [];
				const own = (ids: string[]) => ids.filter(id => id === me.id);
				return [{ ...project, summary: '', leadIds: own(project.leadIds), contributorIds: own(project.contributorIds), log: [], links: [], pages: [], requestIds: [], inactiveIds: [], facts: undefined, parts: undefined, pulse: undefined, updates: undefined, contactId: undefined }];
			}
			return listsProject(project, me) ? [{ ...project, log: [], links: [], pages: [], requestIds: [], inactiveIds: [], facts: undefined, updates: undefined, ...(project.parts ? { parts: project.parts.map(part => ({ id: part.id, name: part.name, personIds: part.personIds })) } : {}) }] : [];
		}),
		// One sent without a name has none stored, so there is none to leave out here.
		feedback,
		rounds: exec ? d.rounds : d.rounds.map(round => ({ ...round, unpaired: [] })),
		// Your own one-on-ones. Execs also get round pairings, without the details, to see how a round went.
		meetings: d.meetings.flatMap(m => {
			if (m.a === me.id || m.b === me.id) return [m];
			// Who was paired with whom in the weekly round is public; the rest of a meeting is not.
			const open = d.rounds.find(round => round.id === m.roundId)?.kind === 'weekly';
			return (exec || open) && m.roundId ? [{ ...m, note: undefined, place: undefined, at: undefined }] : [];
		})
	};
}
