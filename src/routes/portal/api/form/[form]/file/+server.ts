// One file for a form just sent: the body is the file, and ?record=, ?field= and ?name= say where it goes.
import { error, json } from '@sveltejs/kit';
import { FILE_LIMIT, fileType, mayFill, PORTAL_FORMS } from '$lib/portal/portalForms';
import { formClosed } from '$lib/portal/opening';
import { attachFile, formsConnected } from '$lib/server/portal/forms';
import { allowVisitor, sender } from '$lib/server/portal/formSender';

export async function POST({ params, request, url, cookies, getClientAddress }) {
	const form = Object.hasOwn(PORTAL_FORMS, params.form) ? PORTAL_FORMS[params.form] : null;
	const field = form?.fields.find(item => item.type === 'files' && item.id === url.searchParams.get('field'));
	const record = url.searchParams.get('record') ?? '';
	if (!form || !field || !formsConnected() || !/^rec[A-Za-z0-9]{14}$/.test(record)) error(404);
	const person = await sender(cookies, form);
	if (!mayFill(form, person?.role) || formClosed(person, params.form)) error(403);
	const name = (url.searchParams.get('name') ?? '').replace(/[\\/\p{Cc}]/gu, ' ').trim().slice(-120) || 'file';
	const type = fileType(name, (request.headers.get('content-type') ?? '').split(';')[0]);
	if (!type) error(415, 'Photos and PDFs only.');
	const bytes = await request.arrayBuffer();
	if (!bytes.byteLength || bytes.byteLength > FILE_LIMIT) error(413, 'Over 4 MB.');
	if (!person) await allowVisitor(getClientAddress(), 'file');
	const added = await attachFile(params.form, person, record, field.id, { name, type, bytes }).catch(problem => (console.error('Attaching a file failed', params.form, problem), null));
	if (added === null) error(502, 'The file could not be saved just now.');
	if (!added) error(403);
	return json({ ok: true });
}
