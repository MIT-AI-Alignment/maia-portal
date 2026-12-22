// The database, held in memory: the portal's example data and the few queries Atlas makes outside of it.
import { seed } from '../../src/lib/portal/seed.ts';

let data = seed();
export const people = () => data.people;
export const current = () => data;
export const SLACK = new Map(data.people.map(p => [`U${p.id.toUpperCase()}`, p.id]));
const seen = data.people.filter((_, i) => i % 4).map((p, i) => ({ person_id: p.id, at: new Date(Date.UTC(2026, 10, 23 - (i % 9), 15)) }));

export const configured = () => true;
function query(strings, ...values) {
	// sql(['a', 'b']) makes a list for `in`.
	if (!strings.raw) return strings;
	const text = strings.join('?').replace(/\s+/g, ' ').trim();
	const flat = values.flat().map(value => String(value ?? '').toLowerCase());
	if (/^select person_id from portal\.slack_people where slack_id/.test(text)) return [...SLACK].filter(([id]) => id === values[0]).map(([, person_id]) => ({ person_id }));
	if (/^select slack_id from portal\.slack_people/.test(text)) return [...SLACK].filter(([, id]) => id === values[0]).map(([slack_id]) => ({ slack_id }));
	if (/from portal\.people where/.test(text)) return data.people.filter(p => flat.includes(p.email.toLowerCase()) || flat.includes(p.id));
	if (/from portal\.people/.test(text)) return data.people;
	if (/from portal\.seen/.test(text)) return seen;
	return [];
}
const db = (...args) => { const got = query(...args); return args[0].raw ? Promise.resolve(got) : got; };
db.json = value => value;
db.unsafe = async () => [];
export const sql = () => db;
export const load = async () => structuredClone(data);
export const save = async (_tx, _before, after) => { data = after; };
export const transact = async change => change(db, structuredClone(data));
