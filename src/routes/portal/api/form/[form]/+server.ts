// A form filled in inside the portal: the answers become a row in Airtable, under the signed-in person's name,
// or the one typed in when the form is open to people who are not signed in.
// Its files follow one at a time (file/+server.ts), because a request here may carry at most about 4 MB.
import { error, json } from '@sveltejs/kit';
import { mayFill, PORTAL_FORMS, problems, withProjects, type Answers } from '$lib/portal/portalForms';
import { OPENS_SOON, formClosed } from '$lib/portal/opening';
import { formsConnected, saveAnswers } from '$lib/server/portal/forms';
import { allowVisitor, sender } from '$lib/server/portal/formSender';
import { helpWith } from '$lib/server/portal/emailChange';
import { introduce, projectsNow } from '$lib/server/portal/organizing';

export async function POST({ params, request, cookies, url, getClientAddress }) {
	let form = Object.hasOwn(PORTAL_FORMS, params.form) ? PORTAL_FORMS[params.form] : null;
	// A draft has nowhere to go yet.
	if (!form || form.draft || !formsConnected()) error(404, 'This form is not connected.');
	const person = await sender(cookies, form);
	if (!mayFill(form, person?.role)) error(403, 'This form is for members.');
	if (formClosed(person, params.form)) error(403, OPENS_SOON);
	const projects = form.fields.some(field => field.projects) ? await projectsNow() : [];
	form = withProjects(form, projects);
	const raw = await request.text();
	if (raw.length > 20_000) error(413, 'Too long');
	const body: unknown = (() => { try { return JSON.parse(raw); } catch { return null; } })();
	if (!body || typeof body !== 'object') error(400, 'Something in the form is missing.');
	const answers: Answers = Object.fromEntries(form.fields.map(field => [field.id, String((body as Answers)[field.id] ?? '')]));
	// `site` is a box people never see. Something that fills in every box is not a person.
	if (!person && (body as Answers).site) error(400, 'Something in the form is missing.');
	// It is already tomorrow somewhere and still yesterday elsewhere, so a date is refused only when it is wrong everywhere.
	const day = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString().slice(0, 10);
	if (Object.keys(problems(form, answers, day(14), !person, day(-12))).length) error(400, 'Something in the form is missing.');
	if (!person) await allowVisitor(getClientAddress(), 'form');
	const from = person ?? { name: answers.name.trim(), email: answers.email.trim() };
	const record = await saveAnswers(params.form, from, answers).catch(problem => (console.error('Saving a form failed', params.form, problem), null));
	if (!record) error(502, 'It could not be saved just now. Try again.');
	// Exec and whoever offered to help are put in touch at once, and the page says where.
	const reached = params.form === 'organizing' && person ? await introduce(person, answers, projects, record) : undefined;
	// A new sign-in email, or a code for someone who can't log in, is seen to at once. Their message is saved either way.
	const next = params.form === 'support' ? await helpWith(person, answers, record, url.origin).catch(problem => (console.error('Help with a support form failed', problem), undefined)) : undefined;
	return json({ record, reached, next });
}
