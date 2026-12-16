// Who is sending a form. Example accounts may look at one but not send it: the rows are real.
import { error, type Cookies } from '@sveltejs/kit';
import { isExample, type Person } from '$lib/portal/model';
import { configured, load, sql } from './db';
import { sessionPerson } from './session';

export async function sender(cookies: Cookies): Promise<Person> {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	const person = id ? (await load(sql())).people.find(p => p.id === id) : undefined;
	if (!person) error(401, 'Sign in again');
	if (isExample(person.id)) error(403, 'Example accounts cannot send forms.');
	return person;
}
