// The forms people fill in inside the portal (/portal/forms/<id>/): their questions and what counts as an
// answer. The page draws a form from this, and the server checks the answers against it again before writing
// them to Airtable (src/lib/server/portal/forms.ts, which says where each answer goes). Name and email are
// never asked: the portal knows who is signed in.
import { can, type Role } from './model.ts';

export type FormField = {
	id: string;
	label: string;
	type: 'money' | 'date' | 'pick' | 'switch' | 'line' | 'email' | 'text' | 'files';
	options?: string[];
	/** What it holds before anyone touches it. */
	start?: string;
	optional?: boolean;
	/** Takes half the row on a wide screen. */
	half?: boolean;
	/** Asked only when another question has this answer. */
	when?: { id: string; is: string };
	/** For a date: cannot be after today. */
	past?: boolean;
};
export type PortalForm = { title: string; members?: boolean; fields: FormField[]; send: string };
export type Answers = Record<string, string>;

export const PORTAL_FORMS: Record<string, PortalForm> = {
	reimbursement: {
		title: 'Reimbursement', members: true, send: 'Send request',
		fields: [
			{ id: 'amount', label: 'Amount (USD)', type: 'money', half: true },
			{ id: 'date', label: 'Expense date', type: 'date', half: true, past: true },
			{
				id: 'event', label: 'Event', type: 'pick',
				// The choices of the Event column, spelled as they are there.
				options: [
					'Orientation Week', 'Boat Cruise', 'Summer Workshop', 'Organizer Retreat', 'AISF Session', 'Member Meeting', 'Speaker Event', 'MAIA Social',
					'MAIA x AIST Social', 'Strategy Dinner', 'Doing Good Session', 'Organizer Coworking', 'Team Building', 'Tabling or Club Fair', 'Conference', 'CPW',
					'Other Event', 'Office Supplies and Snacks', 'Not for an Event'
				]
			},
			{ id: 'what', label: 'What you paid for', type: 'line' },
			{ id: 'receipts', label: 'Receipts', type: 'files' },
			{ id: 'pay', label: 'Payment', type: 'switch', options: ['Bank transfer', 'PayPal'], start: 'Bank transfer' },
			{ id: 'paypal', label: 'PayPal email', type: 'email', when: { id: 'pay', is: 'PayPal' } },
			{ id: 'notes', label: 'Notes', type: 'text', optional: true }
		]
	}
};

export const mayFill = (form: PortalForm, role: Role) => !form.members || can(role, 'jobs');

/** The questions asked, given the answers so far. */
export const asked = (form: PortalForm, answers: Answers) => form.fields.filter(field => !field.when || answers[field.when.id] === field.when.is);

export const FILE_LIMIT = 4 * 1024 * 1024;
export const FILES_MOST = 10;
/** Photos and PDFs. The type a browser gives, or worked out from the name when it gives none. */
export function fileType(name: string, type: string): string | null {
	const ending = name.toLowerCase().split('.').pop() ?? '';
	const known: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif' };
	const found = type || known[ending] || '';
	return Object.values(known).includes(found) ? found : null;
}

/** "$1,234.5" as 1234.5; null when it is not an amount of money. */
export function money(text: string): number | null {
	const plain = text.trim().replace(/^\$\s*/, '');
	if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{1,2})?$/.test(plain) || !/\d/.test(plain)) return null;
	const value = Number(plain.replace(/,/g, ''));
	return value > 0 && value < 100_000 ? value : null;
}

const realDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

/** What is wrong with the answers, by question. `today` is YYYY-MM-DD; files are checked where they are. */
export function problems(form: PortalForm, answers: Answers, today: string): Record<string, string> {
	const found: Record<string, string> = {};
	for (const field of asked(form, answers)) {
		if (field.type === 'files') continue;
		const answer = (answers[field.id] ?? '').trim();
		if (!answer) {
			if (!field.optional) found[field.id] = field.type === 'pick' || field.type === 'date' ? `Choose ${field.type === 'date' ? 'a date' : 'one'}` : 'Fill this in';
		} else if (field.type === 'money' && money(answer) === null) found[field.id] = 'Enter an amount, such as 42.50';
		else if (field.type === 'date' && (!realDate(answer) || (field.past && answer > today))) found[field.id] = 'Choose a date up to today';
		else if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) found[field.id] = 'Enter an email address';
		else if (field.options && !field.options.includes(answer)) found[field.id] = 'Choose one';
		else if (answer.length > (field.type === 'text' ? 4000 : 300)) found[field.id] = 'Too long';
	}
	return found;
}
