// The database, held in memory: the portal's example data and the few queries Atlas makes outside of it.
import { seed } from '../../src/lib/portal/seed.ts';

let data = seed();
// An exec with a project to log hours on.
data.projects.find(p => p.id === 'p-speakers').contributorIds.push('dreyes');
export const people = () => data.people;
export const current = () => data;
export const SLACK = new Map(data.people.map(p => [`U${p.id.toUpperCase()}`, p.id]));
const seen = data.people.filter((_, i) => i % 4).map((p, i) => ({ person_id: p.id, at: new Date(Date.UTC(2026, 10, 23 - (i % 9), 15)) }));

/** What people have told Atlas about themselves (portal.atlas_notes). */
export const told = [];
function notes(text, values) {
	if (/^select count/.test(text)) return [{ count: told.filter(n => n.person_id === values[0]).length }];
	if (/where n\.shared/.test(text)) return told.filter(n => n.shared).map(n => ({ ...n, name: data.people.find(p => p.id === n.person_id).name }));
	if (/^select/.test(text)) return told.filter(n => n.person_id === values[0]);
	if (/^insert/.test(text)) { const [id, person_id, kind, text, place, until, shared, away_from] = values; told.push({ id, person_id, kind, text, place, until, shared, away_from }); return []; }
	const goes = /until < current_date/.test(text) ? () => false : /where id = /.test(text) ? n => n.id === values[0] && n.person_id === values[1] : /and id = /.test(text) ? n => n.person_id === values[0] && n.id === values[1] : n => n.person_id === values[0];
	const gone = told.filter(goes);
	for (const one of gone) told.splice(told.indexOf(one), 1);
	return Object.assign([], { count: gone.length });
}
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
	if (/portal\.atlas_notes/.test(text)) return notes(text, values);
	return [];
}
const db = (...args) => { const got = query(...args); return args[0].raw ? Promise.resolve(got) : got; };
db.json = value => value;
db.begin = async work => work(db);
db.unsafe = async () => [];
export const sql = () => db;
export const load = async () => structuredClone(data);
export const sentKeys = async () => new Set();
export const save = async (_tx, _before, after) => { data = after; };
export const transact = async change => change(db, structuredClone(data));
