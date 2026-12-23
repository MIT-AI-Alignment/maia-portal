// How each collection of the Database type maps to its table in the `portal` schema.
import type { Database } from './model.ts';

export type Table = { key: string[]; newestFirst?: boolean; byEvent?: boolean };
// `newestFirst` collections are the ones actions add to at the front.
// `byEvent` collections are maps from an event id (or what was hearted) to a list of people.
export const TABLES: Record<keyof Database, Table> = {
	people: { key: ['id'] }, events: { key: ['id'] },
	rsvps: { key: ['id'], byEvent: true }, checkins: { key: ['id'], byEvent: true }, hearts: { key: ['id'], byEvent: true },
	posts: { key: ['id'], newestFirst: true }, annotations: { key: ['id'] }, comments: { key: ['id'] },
	questions: { key: ['id'] }, forecasts: { key: ['questionId', 'personId'] }, polls: { key: ['id'], newestFirst: true }, thanks: { key: ['id'], newestFirst: true }, cohorts: { key: ['id'] },
	applications: { key: ['id'] }, forms: { key: ['id'] }, register: { key: ['personId', 'week'] }, standouts: { key: ['personId', 'week'] }, reflections: { key: ['id'] }, rankings: { key: ['by', 'term'] },
	switches: { key: ['id'], newestFirst: true }, membership: { key: ['id'], newestFirst: true },
	projects: { key: ['id'], newestFirst: true }, rounds: { key: ['id'], newestFirst: true },
	meetings: { key: ['id'], newestFirst: true }, feedback: { key: ['id'], newestFirst: true }, features: { key: ['id'] }
};
export const NAMES = Object.keys(TABLES) as (keyof Database)[];
