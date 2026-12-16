// Forms listed on the Account page. One whose address starts with / is a page of the portal (portalForms.ts);
// the others still live where they were made.
import { can, isExample, type Role } from './model.ts';

export type FormLink = { label: string; about: string; url: string; members?: boolean };

/** Portal support (MAIA Operations 2026-27, Portal Support): no account, missing records, wrong details, bugs. Linked from the sign-in page too. */
export const SUPPORT_FORM = 'https://airtable.com/app1M6JuPzwIFSo00/pagpdJlRE1Y2xEMfh/form';

export const FORMS: FormLink[] = [
	{ label: 'Portal support', about: 'Something missing or wrong in the portal, such as an earlier term not shown, or a bug', url: SUPPORT_FORM },
	{ label: 'Compute', about: 'GPUs or API credits for AI safety research, funded through CBAI', url: 'https://airtable.com/appTt9u5DVOpinDbq/pagUVhyhAV7K0nwyq/form', members: true },
	{ label: 'Reimbursement', about: 'Money you spent for MAIA, with the receipts', url: '/portal/forms/reimbursement/', members: true },
	{ label: 'Conference travel', about: 'MAIA funding to attend an AI safety conference', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagSyP9UXCmKxRWto/form' },
	{ label: 'AISF fellow referral', about: 'Suggest a next step for a fellow, such as a research mentor or facilitating', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagH9eYbfsdo1H3FN/form', members: true },
	{ label: 'Member check-in', about: 'Your records and career goals, for active members', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagLTvSxLVSYq5856/form', members: true }
];

/** The forms this role is shown: some are for members and up. */
export const formsFor = (role: Role) => FORMS.filter(form => !form.members || can(role, 'jobs'));

/** Documents only exec are shown. Each is in the shared drive, which decides who can open it. */
export const EXEC_LINKS: FormLink[] = [
	{ label: 'MAIA exec accounts', about: 'Every account MAIA holds, who pays for it and who to ask', url: 'https://docs.google.com/spreadsheets/d/1fTjIBnUK42SKnJ6xliQ3p8bsTfBLH6KVC_MwBbq6JCU/edit' }
];

/** Exec's links, for a real exec: example accounts are shown none. */
export const execLinksFor = (person: { id: string; role: Role }) => (person.role === 'exec' && !isExample(person.id) ? EXEC_LINKS : []);
