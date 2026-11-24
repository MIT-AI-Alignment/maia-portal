// What one signed-in person is sent. The browser holds a copy of the database, so
// anything they may not see has to be removed here rather than hidden by a page.
import { can } from '../../portal/model.ts';
import { canSee } from '../../portal/actions.ts';
import type { Database, Person } from '../../portal/model.ts';

export const EMPTY: Database = {
	people: [], events: [], rsvps: {}, checkins: {}, posts: [], annotations: [], comments: [], questions: [],
	forecasts: [], cohorts: [], applications: [], forms: [], register: [], switches: [], membership: [],
	jobs: [], rounds: [], meetings: []
};

export function view(d: Database, me: Person): Database {
	const member = can(me.role, 'directory');
	const organizer = can(me.role, 'register');
	const exec = can(me.role, 'approvals');
	const facilitators = new Set(d.cohorts.find(c => c.id === me.cohortId)?.facilitatorIds ?? []);
	const mine = <T extends { personId: string }>(list: T[]) => list.filter(item => item.personId === me.id);

	return {
		...d,
		// Fellows see names, plus contact details for their own facilitators. Card status is for execs.
		people: d.people.map(p => {
			if (p.id === me.id || exec) return p;
			const { card: _card, ...rest } = p;
			return member || facilitators.has(p.id) ? rest : { ...rest, email: '', year: '', course: '' };
		}),
		events: d.events.filter(event => canSee(event.audience, me.role)),
		checkins: organizer ? d.checkins : Object.fromEntries(
			Object.entries(d.checkins).filter(([, people]) => people.includes(me.id)).map(([id]) => [id, [me.id]])),
		applications: can(me.role, 'applications') ? d.applications : [],
		// Organizers get ratings for the aggregate view; what a fellow wrote stays with them.
		forms: organizer ? d.forms.map(f => (f.personId === me.id ? f : { ...f, takeaway: '', improve: '' })) : mine(d.forms),
		register: organizer ? d.register : mine(d.register),
		switches: exec ? d.switches : mine(d.switches),
		membership: exec ? d.membership : mine(d.membership),
		jobs: can(me.role, 'jobs') ? d.jobs : [],
		rounds: exec ? d.rounds : d.rounds.map(round => ({ ...round, unpaired: [] })),
		// Your own one-on-ones. Execs also get round pairings, without the details, to see how a round went.
		meetings: d.meetings.flatMap(m => {
			if (m.a === me.id || m.b === me.id) return [m];
			return exec && m.roundId ? [{ ...m, note: undefined, place: undefined }] : [];
		})
	};
}
