// Forms listed on the Account page. Each is a page of the portal (portalForms.ts), except Compute: its page is built
// (/portal/forms/compute/), and CBAI's own form stays linked until the portal's token can write to their base.
import { can, type Person } from './model.ts';
import { formClosed } from './opening.ts';

/** `id` is the form's in portalForms.ts, whichever page it links to. */
export type FormLink = { id: string; label: string; about: string; url: string; members?: boolean };

/** Portal support: wrong or missing account information, bugs, email changes, suggestions. Open without signing in, and linked from the sign-in page. */
export const SUPPORT_FORM = '/portal/forms/support/';

export const FORMS: FormLink[] = [
	{ id: 'organizing', label: 'Help with MAIA', about: 'Offer to help with a project or suggest one', url: '/portal/forms/organizing/' },
	{ id: 'support', label: 'Portal support', about: 'Report a bug, fix your account information or suggest a feature', url: SUPPORT_FORM },
	{ id: 'compute', label: 'Compute', about: 'GPUs or API credits for AI safety research, funded through CBAI', url: 'https://airtable.com/appTt9u5DVOpinDbq/pagUVhyhAV7K0nwyq/form', members: true },
	{ id: 'reimbursement', label: 'Reimbursement', about: 'Repayment for MAIA expenses', url: '/portal/forms/reimbursement/', members: true },
	{ id: 'travel', label: 'Conference travel', about: 'MAIA funding to attend an AI safety conference', url: '/portal/forms/travel/' },
	{ id: 'feedback', label: 'Feedback', about: 'Anything about MAIA, anonymous unless you add your name', url: '/portal/forms/feedback/' },
	{ id: 'aisf-referral', label: 'AISF referral', about: 'Someone who should apply to AISF', url: '/portal/forms/aisf-referral/' },
	{ id: 'member-referral', label: 'Membership referral', about: 'Someone who should be a MAIA member', url: '/portal/forms/member-referral/', members: true },
	{ id: 'fellow-referral', label: 'AISF fellow referral', about: 'Suggest a next step for a fellow, such as a research mentor or facilitating', url: '/portal/forms/fellow-referral/', members: true },
	{ id: 'check-in', label: 'Member check-in', about: 'What you are working on and what MAIA could do for you', url: '/portal/forms/check-in/', members: true }
];

/** The forms this person is shown: some are for members and up, and some are not open to everyone yet (opening.ts). */
export const formsFor = (person: Person) => FORMS.filter(form => (!form.members || can(person.role, 'jobs')) && !formClosed(person, form.id));

