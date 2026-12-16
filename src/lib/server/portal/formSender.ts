// Who is sending a form. Example accounts may look at one but not send it: the rows are real.
import { error, type Cookies } from '@sveltejs/kit';
import { isExample, type Person } from '$lib/portal/model';
import type { PortalForm } from '$lib/portal/portalForms';
import { configured, load, sql } from './db';
import { hash, sessionPerson } from './session';

/** The signed-in person, or null for someone signed out when the form is open to them. */
export async function sender(cookies: Cookies, form: PortalForm): Promise<Person | null> {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	const person = id ? (await load(sql())).people.find(p => p.id === id) : undefined;
	if (!person && form.open) return null;
	if (!person) error(401, 'Sign in again');
	if (isExample(person.id)) error(403, 'Example accounts cannot send forms.');
	return person;
}

// What someone signed out may send: this many an hour from one network address, and this many a day from everyone.
const LIMITS = { form: [5, 100], file: [20, 300] } as const;

/** Counts something sent by someone signed out, and refuses it past the limits. */
export async function allowVisitor(address: string, kind: keyof typeof LIMITS): Promise<void> {
	const visitor = await hash(`form:${address}`);
	const [perHour, perDay] = LIMITS[kind];
	const refused = await sql().begin(async db => {
		await db`select pg_advisory_xact_lock(hashtext('portal.form_visits'))`;
		await db`delete from portal.form_visits where at < now() - interval '1 day'`;
		const [{ mine, all }] = await db<{ mine: number; all: number }[]>`
			select count(*) filter (where visitor_hash = ${visitor} and at > now() - interval '1 hour')::int as mine, count(*)::int as all
			from portal.form_visits where kind = ${kind}`;
		if (mine >= perHour || all >= perDay) return true;
		await db`insert into portal.form_visits (visitor_hash, kind) values (${visitor}, ${kind})`;
		return false;
	});
	if (refused) error(429, 'Too many messages just now. Try again later, or write to exec@mitaialignment.org.');
}
