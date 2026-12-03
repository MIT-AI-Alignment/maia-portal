// Forms people fill in outside the portal, listed on the Account page. Each still lives where it was made.
import { can, type Role } from './model.ts';

export type FormLink = { label: string; about: string; url: string; members?: boolean };

export const FORMS: FormLink[] = [
	{ label: 'Compute', about: 'GPUs or API credits for AI safety research, funded through CBAI', url: 'https://airtable.com/appTt9u5DVOpinDbq/pagUVhyhAV7K0nwyq/form', members: true },
	{ label: 'Reimbursement', about: 'Money you spent for MAIA, with the receipts', url: 'https://airtable.com/appmfPejcK3lp2StV/pagNu2NwGpfdoZWM9/form', members: true },
	{ label: 'Conference travel', about: 'MAIA funding to attend an AI safety conference', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagSyP9UXCmKxRWto/form' },
	{ label: 'AISF fellow referral', about: 'Suggest a next step for a fellow, such as a research mentor or facilitating', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagH9eYbfsdo1H3FN/form', members: true },
	{ label: 'Member check-in', about: 'Your records and career goals, for active members', url: 'https://airtable.com/app3u6UqyNPuDm3bn/pagLTvSxLVSYq5856/form', members: true }
];

/** The forms this role is shown: some are for members and up. */
export const formsFor = (role: Role) => FORMS.filter(form => !form.members || can(role, 'jobs'));
