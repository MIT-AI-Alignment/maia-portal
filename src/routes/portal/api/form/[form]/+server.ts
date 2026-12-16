// A form filled in inside the portal: the answers become a row in Airtable, under the signed-in person's name.
// Its files follow one at a time (file/+server.ts), because a request here may carry at most about 4 MB.
import { error, json } from '@sveltejs/kit';
import { mayFill, PORTAL_FORMS, problems, type Answers } from '$lib/portal/portalForms';
import { formsConnected, saveAnswers } from '$lib/server/portal/forms';
import { sender } from '$lib/server/portal/formSender';

export async function POST({ params, request, cookies }) {
	const form = Object.hasOwn(PORTAL_FORMS, params.form) ? PORTAL_FORMS[params.form] : null;
	if (!form || !formsConnected()) error(404, 'This form is not connected.');
	const person = await sender(cookies);
	if (!mayFill(form, person.role)) error(403, 'This form is for members.');
	const raw = await request.text();
	if (raw.length > 20_000) error(413, 'Too long');
	const body: unknown = (() => { try { return JSON.parse(raw); } catch { return null; } })();
	if (!body || typeof body !== 'object') error(400, 'Something in the form is missing.');
	const answers: Answers = Object.fromEntries(form.fields.map(field => [field.id, String((body as Answers)[field.id] ?? '')]));
	// A day ahead of UTC is today somewhere, so a date is only refused when it is in the future everywhere.
	if (Object.keys(problems(form, answers, new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10))).length) error(400, 'Something in the form is missing.');
	const record = await saveAnswers(params.form, person, answers).catch(problem => (console.error('Saving a form failed', params.form, problem), null));
	if (!record) error(502, 'It could not be saved just now. Try again.');
	return json({ record });
}
