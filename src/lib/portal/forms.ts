// Forms listed on the Account page. Each is a page of the portal (portalForms.ts), except Compute: its page is built
// (/portal/forms/compute/), and CBAI's own form stays linked until the portal's token can write to their base.
import { can, isExample, type Role } from './model.ts';

export type FormLink = { label: string; about: string; url: string; members?: boolean };

/** Portal support: no account, missing records, wrong details, bugs. Open without signing in, and linked from the sign-in page. */
export const SUPPORT_FORM = '/portal/forms/support/';

export const FORMS: FormLink[] = [
	{ label: 'Portal support', about: 'Something missing or wrong in the portal, such as an earlier term not shown, or a bug', url: SUPPORT_FORM },
	{ label: 'Compute', about: 'GPUs or API credits for AI safety research, funded through CBAI', url: 'https://airtable.com/appTt9u5DVOpinDbq/pagUVhyhAV7K0nwyq/form', members: true },
	{ label: 'Reimbursement', about: 'Repayment for MAIA expenses', url: '/portal/forms/reimbursement/', members: true },
	{ label: 'Conference travel', about: 'MAIA funding to attend an AI safety conference', url: '/portal/forms/travel/' },
	{ label: 'Feedback', about: 'Anything about MAIA, anonymous unless you add your name', url: '/portal/forms/feedback/' },
	{ label: 'AISF referral', about: 'Someone who should apply to AISF', url: '/portal/forms/aisf-referral/' },
	{ label: 'Membership referral', about: 'Someone who should be a MAIA member', url: '/portal/forms/member-referral/', members: true },
	{ label: 'AISF fellow referral', about: 'Suggest a next step for a fellow, such as a research mentor or facilitating', url: '/portal/forms/fellow-referral/', members: true },
	{ label: 'Member check-in', about: 'What you are working on and what MAIA could do for you', url: '/portal/forms/check-in/', members: true }
];

/** The forms this role is shown: some are for members and up. */
export const formsFor = (role: Role) => FORMS.filter(form => !form.members || can(role, 'jobs'));

/** Documents only exec are shown. Each is in the shared drive, which decides who can open it. */
export const EXEC_LINKS: FormLink[] = [
	{ label: 'MAIA exec accounts', about: 'Spreadsheet of MAIA’s accounts', url: 'https://docs.google.com/spreadsheets/d/1fTjIBnUK42SKnJ6xliQ3p8bsTfBLH6KVC_MwBbq6JCU/edit' }
];

/** Exec's links, for a real exec: example accounts are shown none. */
export const execLinksFor = (person: { id: string; role: Role }) => (person.role === 'exec' && !isExample(person.id) ? EXEC_LINKS : []);
