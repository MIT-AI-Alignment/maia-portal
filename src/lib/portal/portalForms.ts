// The forms people fill in inside the portal (/portal/forms/<id>/): their questions and what counts as an
// answer. The page draws a form from this, and the server checks the answers against it again before writing
// them to Airtable (src/lib/server/portal/forms.ts, which says where each answer goes). Name and email are
// not asked of anyone signed in. Support is also open to people who are not, and asks them.
import { can, isExample, type Project, type Role } from './model.ts';
import { MEETINGS_OPEN } from './opening.ts';

export type FormField = {
	id: string;
	label: string;
	/** `checks` takes several options, kept one to a line; `agree` is a box to tick, kept as "yes". */
	type: 'money' | 'date' | 'pick' | 'switch' | 'checks' | 'agree' | 'line' | 'email' | 'link' | 'text' | 'files';
	options?: string[];
	/** What it holds before anyone touches it. */
	start?: string;
	optional?: boolean;
	/** Optional, but marked as recommended. */
	recommended?: boolean;
	/** Takes half the row on a wide screen. */
	half?: boolean;
	/** Asked only when the other answers call for it. */
	when?: (answers: Answers) => boolean;
	/** Asked only of someone who is not signed in. */
	guest?: boolean;
	/** For a date: cannot be after today. */
	past?: boolean;
	/** For a date: no earlier than today, or than another question's answer. */
	from?: string;
	/** Not needed once one of these other questions is answered. */
	or?: string[];
	/** Can be left out, given the other answers. */
	spare?: (answers: Answers) => boolean;
	/** Offers MAIA's live projects by name, in a dropdown that takes several (`withProjects`). */
	projects?: boolean;
	/** A heading above it, where a long form starts a new part. */
	part?: string;
};
export type PortalForm = {
	title: string; send: string; sent: string; fields: FormField[];
	/** A sentence at the top, over the questions. */
	intro?: string;
	members?: boolean;
	/** Still being written: only exec can open it, and it cannot be sent. */
	draft?: boolean;
	/** Open to people who are not signed in. */
	open?: boolean;
	/** Whether these answers are kept without saying whose they are. */
	unsigned?: (answers: Answers) => boolean;
};
export type Answers = Record<string, string>;

/** What was ticked in a `checks` answer. */
export const ticked = (answer = '') => answer.split('\n').filter(Boolean);

/** The topic picked already for someone who comes from their sign-in address on Account. */
export const EMAIL_CHANGE = 'Account email change';
/** Picked already for someone who comes from the sign-in page, or from the email saying an address has no account. */
export const NO_LOGIN = "Can't log in";
/** Picked already for someone who comes from setting up their account. */
export const ONBOARDING = 'Trouble with onboarding';
/** What someone can ask Portal support for. The choices of the column in Airtable, spelled as they are there. */
export const SUPPORT_TOPICS = [
	NO_LOGIN, ONBOARDING, 'Wrong/missing account information', 'Portal bug report', EMAIL_CHANGE, 'Portal feature request', 'Something else'
];
const about = (topic: string) => (answers: Answers) => ticked(answers.request).includes(topic);

// The spring check-in asks the rest only of members who are staying.
export const STAYING = ['Yes', 'Taking the semester off', 'Leaving MAIA'];
export const SECTIONS = ['In the office', 'On campus', 'Either'];
export const HELP = ['Speaker events', 'Socials', 'AISF curriculum', 'Research projects', 'Outreach and recruiting', 'Operations'];
/** What the organizing interest form is for, at its top and on the Projects page. */
export const HELP_WORDS = "Tell exec which projects and how you'd like to help! We'll talk with you about organizing for it.";
/** On the organizing interest form, for someone with nothing in mind. */
export const NOT_SURE = "I'm not sure yet";
export const WAYS = [
	'Planning events', 'Hosting speakers', 'Facilitating AISF', 'Writing curriculum', 'Research projects', 'Recruiting and tabling', 'Writing and social media',
	'Design and merch', 'Photos and video', 'Website and portal', 'Food, rooms and logistics', NOT_SURE
];
const staying = (answers: Answers) => answers.staying === 'Yes';
const leaving = (answers: Answers) => !!answers.staying && answers.staying !== 'Yes';

export const PORTAL_FORMS: Record<string, PortalForm> = {
	reimbursement: {
		title: 'Reimbursement', members: true, send: 'Send request', sent: 'Request sent',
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
			{ id: 'paypal', label: 'PayPal email', type: 'email', when: answers => answers.pay === 'PayPal' },
			{ id: 'notes', label: 'Notes', type: 'text', optional: true }
		]
	},
	travel: {
		title: 'Conference travel', send: 'Send request', sent: 'Request sent',
		fields: [
			{ id: 'conference', label: 'Conference', type: 'line' },
			{ id: 'link', label: 'Website', type: 'link', optional: true, half: true },
			{ id: 'place', label: 'City and country', type: 'line', half: true },
			{ id: 'start', label: 'First day', type: 'date', from: 'today', half: true },
			{ id: 'end', label: 'Last day', type: 'date', from: 'start', half: true },
			{
				id: 'status', label: 'Your registration', type: 'pick',
				options: ['Planning to apply or register', 'Applied; awaiting a decision', 'Accepted; not yet registered', 'Registered', 'No application or registration required', 'Other / unsure']
			},
			{ id: 'why', label: 'Why you want to go, and whether you are presenting', type: 'text' },
			{ id: 'covers', label: 'What MAIA would pay for', type: 'checks', options: ['Transportation', 'Accommodation', 'Conference registration', 'Other'], part: 'Costs' },
			{ id: 'total', label: 'Whole trip (USD)', type: 'money', half: true },
			{ id: 'amount', label: 'Amount from MAIA (USD)', type: 'money', half: true },
			{ id: 'costs', label: 'Cost breakdown', type: 'text' },
			{ id: 'funding', label: 'Other funding, with amounts', type: 'text', optional: true },
			{ id: 'upfront', label: 'Can you pay upfront?', type: 'switch', options: ['Yes, I can pay and get reimbursed', "No, I'd need MAIA to pay upfront"], start: 'Yes, I can pay and get reimbursed' },
			{ id: 'by', label: 'Decision needed by', type: 'date', from: 'today', optional: true, half: true, part: 'Anything else' },
			{ id: 'travel', label: 'Travel dates, where from, and room sharing', type: 'text', optional: true },
			{ id: 'more', label: 'Notes', type: 'text', optional: true },
			{ id: 'wait', label: 'I will wait for an email from MAIA before counting on any funding', type: 'agree' }
		]
	},
	compute: {
		title: 'Compute', members: true, send: 'Send request', sent: 'Request sent',
		fields: [
			{ id: 'access', label: 'Access to', type: 'checks', options: ['RunPod GPUs', 'Claude API', 'OpenAI API', 'OpenRouter', 'Something else'] },
			{ id: 'use', label: 'What you will use it for', type: 'text' },
			{ id: 'cost', label: 'Estimated cost (USD)', type: 'money', half: true },
			{ id: 'until', label: 'Needed until', type: 'date', from: 'today', half: true },
			{ id: 'key', label: 'Public SSH key', type: 'text', when: answers => ticked(answers.access).includes('RunPod GPUs') },
			{ id: 'credit', label: 'I will credit CBAI’s support in any research this produces', type: 'agree', when: answers => (money(answers.cost ?? '') ?? 0) > 1000 },
			{ id: 'notes', label: 'Notes', type: 'line', optional: true }
		]
	},
	feedback: {
		title: 'Feedback', send: 'Send feedback', sent: 'Feedback sent', unsigned: answers => answers.from !== 'My name',
		fields: [
			{ id: 'about', label: 'About', type: 'pick', options: ['AISF', 'Events', ...(MEETINGS_OPEN ? ['Member meetings'] : []), 'Projects', 'Organizers and exec', 'Office', 'Portal or website', 'Something else'] },
			{ id: 'subject', label: 'Subject', type: 'line' },
			{ id: 'feedback', label: 'Feedback', type: 'text' },
			{ id: 'change', label: 'What you would change', type: 'text', optional: true },
			{ id: 'from', label: 'Send as', type: 'switch', options: ['Anonymous', 'My name'], start: 'Anonymous' }
		]
	},
	'check-in': {
		title: 'Member check-in', members: true, send: 'Send check-in', sent: 'Check-in sent',
		fields: [
			{ id: 'now', label: 'What are you working on in AI safety right now?', type: 'text' },
			{ id: 'plan', label: 'How do you plan to be involved in MAIA this year?', type: 'text' },
			{ id: 'help', label: 'What is one thing MAIA could do for you this year?', type: 'text' }
		]
	},
	// Asked of every member and every past member (affiliate) at the start of spring term. Exec read the answers under Applications.
	'spring-check-in': {
		title: 'Spring check-in', members: true, draft: true, send: 'Send check-in', sent: 'Check-in sent',
		fields: [
			{ id: 'staying', label: 'Will you be a member this spring?', type: 'switch', options: STAYING, start: 'Yes' },
			{ id: 'why', label: 'Anything you want exec to know?', type: 'text', optional: true, when: leaving },
			{ id: 'campus', label: 'Will you be in Cambridge this spring?', type: 'switch', options: ['Yes', 'No'], start: 'Yes', when: staying },
			{ id: 'section', label: 'Which member meeting section suits you?', type: 'pick', options: SECTIONS, when: staying, half: true },
			{ id: 'facilitate', label: 'Do you want to facilitate AISF?', type: 'pick', options: ['Yes', 'Maybe', 'No'], when: staying, half: true },
			{ id: 'projects', label: 'What do you want to help with?', type: 'checks', options: HELP, optional: true, when: staying },
			{ id: 'now', label: 'What are you working on in AI safety right now?', type: 'text', when: staying },
			{ id: 'help', label: 'What could MAIA do for you this spring?', type: 'text', optional: true, when: staying }
		]
	},
	// Atlas then opens a conversation between them and exec (server/portal/organizing.ts).
	organizing: {
		title: 'Help with MAIA', intro: HELP_WORDS, send: 'Send to exec', sent: 'Sent to exec',
		fields: [
			{ id: 'ways', label: 'What do you want to help with?', type: 'checks', options: WAYS, or: ['projects', 'idea'] },
			{ id: 'projects', label: 'Current projects', type: 'checks', projects: true, optional: true },
			{ id: 'idea', label: 'Suggest your own project', type: 'text', optional: true },
			{ id: 'note', label: 'Anything you want exec to know?', type: 'text', optional: true }
		]
	},
	'aisf-referral': {
		title: 'Refer someone to AISF', send: 'Send referral', sent: 'Referral sent',
		fields: [
			{ id: 'name', label: 'Their full name', type: 'line', half: true },
			{ id: 'email', label: 'Their email', type: 'email', half: true },
			{ id: 'how', label: 'How you know them', type: 'line' },
			{ id: 'why', label: 'Why AISF would be a good fit', type: 'text' }
		]
	},
	'fellow-referral': {
		title: 'Suggest a next step for a fellow', members: true, send: 'Send suggestion', sent: 'Suggestion sent',
		fields: [
			{ id: 'name', label: 'Fellow’s full name', type: 'line', half: true },
			{ id: 'email', label: 'Fellow’s email', type: 'email', half: true },
			{ id: 'offer', label: 'What you would offer them next', type: 'text' }
		]
	},
	'member-referral': {
		title: 'Refer someone for membership', members: true, send: 'Send referral', sent: 'Referral sent',
		fields: [
			{ id: 'name', label: 'Their full name', type: 'line', half: true },
			{ id: 'email', label: 'Their email', type: 'email', half: true },
			{ id: 'how', label: 'How you know them', type: 'line' },
			{ id: 'why', label: 'Why they would make a good member', type: 'text' }
		]
	},
	support: {
		title: 'Portal support', open: true, send: 'Send', sent: 'Message sent',
		fields: [
			{ id: 'name', label: 'Name', type: 'line', guest: true, half: true },
			{ id: 'email', label: 'Email', type: 'email', guest: true, half: true },
			{ id: 'request', label: 'What you need help with', type: 'checks', options: SUPPORT_TOPICS },
			// Not always the address to answer at, which someone signed out gives above.
			{ id: 'loginEmail', label: "Email you're logging in with", type: 'email', when: about(NO_LOGIN) },
			{ id: 'newEmail', label: 'New sign-in email', type: 'email', when: about(EMAIL_CHANGE) },
			// The new address says it all when that is the only thing asked for.
			{ id: 'details', label: 'Details', type: 'text', spare: answers => answers.request === EMAIL_CHANGE },
			{ id: 'screenshot', label: 'Screenshots', type: 'files', optional: true, recommended: true }
		]
	}
};

/** The projects someone can offer to help with: live ones everyone in the portal may see, by name. */
export const helpable = <T extends Pick<Project, 'id' | 'name' | 'status' | 'tool' | 'visibility'>>(projects: T[]): T[] =>
	projects.filter(p => p.status === 'active' && (!p.tool || p.tool === 'aisf') && p.visibility !== 'exec' && p.visibility !== 'private' && !isExample(p.id)).sort((a, b) => a.name.localeCompare(b.name));
/** The form with those projects among its choices. */
export const withProjects = (form: PortalForm, projects: Parameters<typeof helpable>[0]): PortalForm =>
	form.fields.some(field => field.projects)
		? { ...form, fields: form.fields.map(field => (field.projects ? { ...field, options: [...new Set([...helpable(projects).map(p => p.name), ...(field.options ?? [])])] } : field)) }
		: form;

/** Whether someone may send it: their role, or undefined when they are not signed in. */
export const mayFill = (form: PortalForm, role: Role | undefined) =>
	form.draft ? can(role, 'approvals') : role ? !form.members || can(role, 'jobs') : !!form.open;

/** The questions asked, given the answers so far. `guest`: they are not signed in. */
export const asked = (form: PortalForm, answers: Answers, guest = false) =>
	form.fields.filter(field => (guest || !field.guest) && (!field.when || field.when(answers)));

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

/** Whether a question has to be answered, given the other answers. */
export const needed = (field: FormField, answers: Answers) => !field.optional && !field.spare?.(answers) && !field.or?.some(other => answers[other]?.trim());
/** What `problems` says of a question left out. The page shows it as red, with no words. */
export const MISSING = 'Missing';

/** What is wrong with the answers, by question. `today` is YYYY-MM-DD; files are checked where they are.
 * `earliest` is the first day that counts as today, for a server that cannot tell which day it is for them. */
export function problems(form: PortalForm, answers: Answers, today: string, guest = false, earliest = today): Record<string, string> {
	const found: Record<string, string> = {};
	for (const field of asked(form, answers, guest)) {
		if (field.type === 'files') continue;
		const answer = (answers[field.id] ?? '').trim();
		const from = field.from === 'today' ? earliest : field.from ? answers[field.from] ?? '' : '';
		if (!answer) {
			if (needed(field, answers)) found[field.id] = MISSING;
		} else if (field.type === 'money' && money(answer) === null) found[field.id] = 'Enter an amount, such as 42.50';
		else if (field.type === 'date' && (!realDate(answer) || (field.past && answer > today))) found[field.id] = 'Choose a date up to today';
		else if (field.type === 'date' && answer < from) found[field.id] = field.from === 'today' ? 'Choose a date from today on' : 'This is before the first day';
		else if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) found[field.id] = 'Enter an email address';
		else if (field.type === 'link' && !/^(https?:\/\/)?[^\s/:]+\.[^\s/:]+(\/\S*)?$/i.test(answer)) found[field.id] = 'Enter a web address';
		else if (field.type === 'checks' ? !ticked(answer).every(one => field.options!.includes(one)) : field.options && !field.options.includes(answer)) found[field.id] = 'Choose one';
		else if (answer.length > (field.type === 'text' ? 4000 : 300)) found[field.id] = 'Too long';
	}
	return found;
}
