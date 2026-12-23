// What a membership or AISF applicant did with MAIA before, read from MAIA People as it is now, for exec
// reviewing their application. Found by the application, since an applicant may have no portal account.
import { error, json } from '@sveltejs/kit';
import { can, isExample, type Role } from '$lib/portal/model';
import { configured, sql } from '$lib/server/portal/db';
import { applicantHistory } from '$lib/server/portal/maiaPeople';
import { sessionPerson } from '$lib/server/portal/session';

export async function GET({ params, cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const [me] = await sql()<{ role: Role }[]>`select role from portal.people where id = ${personId}`;
	if (!me || !can(me.role, 'approvals')) error(403);
	// An example exec is shown example applicants only.
	if (isExample(personId) || isExample(params.id)) error(404);
	// A membership application leaves its own result out of the history; an AISF one has nothing to leave out.
	const [membership] = await sql()<{ email: string; at: string }[]>`select email, at::text as at from portal.membership where id = ${params.id}`;
	const [aisf] = membership ? [] : await sql()<{ email: string }[]>`select email from portal.applications where id = ${params.id}`;
	const email = membership?.email ?? aisf?.email;
	if (!email) error(404);
	const past = await applicantHistory(email, membership?.at ?? '').catch(problem => (console.error('Reading an applicant’s history from MAIA People failed', problem), undefined));
	if (past === undefined) error(502, 'MAIA People could not be read just now.');
	return json({ past });
}
