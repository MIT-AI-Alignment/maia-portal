// What people ask of exec (Admin > Requests): reimbursements, conference travel, compute and Portal support.
// They live in Airtable, not in the portal's database: src/lib/server/portal/requests.ts reads the rows and writes
// the decisions back. This file says who may work through them and which changes each kind takes.
import { can, runsOperations, type Person } from './model.ts';

export type Kind = 'reimbursement' | 'travel' | 'compute' | 'support';
export const KINDS: Record<Kind, string> = { reimbursement: 'Reimbursement', travel: 'Conference travel', compute: 'Compute', support: 'Portal support' };

/** What is left to do: someone has to decide, the money has to go out, someone needs help with the portal, or nothing. */
export type Stage = 'decide' | 'pay' | 'help' | 'done';

export type Request = {
	id: string;
	kind: Kind;
	name: string;
	email: string;
	/** What it is for, in a few words. */
	what: string;
	amount: number | null;
	/** What was approved, when it is not the amount asked for. */
	approved?: number;
	sent: string;
	/** For a reimbursement, the day the money was spent. */
	spent?: string;
	/** As Airtable has it. Empty when nobody has touched the row. */
	status: string;
	/** The day they need an answer by. */
	by?: string;
	details: { label: string; value: string }[];
	files: { name: string; url: string }[];
	/** What exec and Operations have written on it, oldest first. */
	notes: string;
};

/** Exec, and whoever holds the Operations title. */
export const handlesRequests = (person: Person | undefined) => runsOperations(person);
/** The kinds someone works through. Portal support is about people's accounts, so it is for exec alone. */
export const kindsFor = (person: Person | undefined) =>
	(Object.keys(KINDS) as Kind[]).filter(kind => handlesRequests(person) && (kind !== 'support' || can(person!.role, 'approvals')));

export type Move = {
	id: string;
	label: string;
	/** The status it writes, as spelled in Airtable. */
	to: string;
	from: Stage[];
	look?: 'primary' | 'danger';
	/** What the button does, on hover. */
	title: string;
};
const reopen = (to: string): Move => ({ id: 'reopen', label: 'Reopen', to, from: ['pay', 'done'], title: 'Take the decision back and put it under To decide' });
export const MOVES: Record<Kind, Move[]> = {
	reimbursement: [
		{ id: 'approve', label: 'Approve', to: 'Approved', from: ['decide'], look: 'primary', title: 'Approve it and move it to To pay' },
		{ id: 'decline', label: 'Decline', to: 'Rejected', from: ['decide'], look: 'danger', title: 'Decline it' },
		{ id: 'paid', label: 'Mark as paid', to: 'Paid', from: ['pay'], look: 'primary', title: 'The money has been sent' },
		reopen('New')
	],
	travel: [
		{ id: 'approve', label: 'Approve', to: 'Approved', from: ['decide'], look: 'primary', title: 'Approve the amount shown' },
		{ id: 'ask', label: 'Needs more info', to: 'More information needed', from: ['decide'], title: 'Keep it open while they answer a question' },
		{ id: 'decline', label: 'Decline', to: 'Declined', from: ['decide'], look: 'danger', title: 'Decline it' },
		reopen('New')
	],
	compute: [
		{ id: 'approve', label: 'Approve', to: 'Yes', from: ['decide'], look: 'primary', title: 'Approve it' },
		{ id: 'decline', label: 'Decline', to: 'No', from: ['decide'], look: 'danger', title: 'Decline it' },
		reopen('')
	],
	support: [
		{ id: 'done', label: 'Mark as done', to: 'Done', from: ['help'], look: 'primary', title: 'It has been dealt with' },
		{ id: 'start', label: 'Mark in progress', to: 'In progress', from: ['help'], title: 'Someone is on it' },
		{ ...reopen('New'), title: 'Put it back under Portal support' }
	]
};

const DONE = ['Paid', 'Rejected', 'Declined', 'Withdrawn', 'Partially approved', 'Yes', 'No'];
/** CBAI's table says Yes and No, which reads as an answer to nothing on its own. */
export const statusLabel = (status: string) => ({ Yes: 'Approved', No: 'Declined', Rejected: 'Declined' })[status] ?? status;
export function stageOf({ kind, status }: Pick<Request, 'kind' | 'status'>): Stage {
	if (kind === 'support') return status === 'Done' ? 'done' : 'help';
	if (status === 'Approved') return kind === 'reimbursement' ? 'pay' : 'done';
	return DONE.includes(status) ? 'done' : 'decide';
}
export const movesFor = (request: Request) => MOVES[request.kind].filter(move => move.from.includes(stageOf(request)) && move.to !== request.status);

/** The status a change leaves: approving part of what was asked for travel has its own. */
export const statusAfter = (request: Pick<Request, 'kind' | 'amount'>, move: Move, approved: number | null) =>
	request.kind === 'travel' && move.id === 'approve' && approved !== null && request.amount !== null && approved < request.amount ? 'Partially approved' : move.to;

/** One line added to a request's notes: the day, who, what they did and anything they wrote. */
export const noteLine = (day: string, who: string, did: string, note: string) => `${day}, ${who}: ${did}${note.trim() ? `. ${note.trim()}` : ''}`;

/** The day a request is listed and sorted by: when the money was spent, otherwise when it was sent. */
export const dated = (request: Pick<Request, 'spent' | 'sent'>) => request.spent ?? request.sent;

/** Those with something to do come first by the day an answer is needed, then the oldest. Finished ones, newest first. */
export const inOrder = (requests: Request[], stage: Stage) => requests.filter(request => stageOf(request) === stage).sort((a, b) =>
	stage === 'done' ? dated(b).localeCompare(dated(a)) : (a.by ?? '9999').localeCompare(b.by ?? '9999') || dated(a).localeCompare(dated(b)));

export const dollars = (amount: number) => amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });

/** A description up to this long is read in full in the row itself once it is open. */
const LONG = 80;
export const fitsRow = (request: Pick<Request, 'what'>) => request.what.length <= LONG;
/** What an open request lists: its details, with the description said once, in the row or here. */
export function linesOf(request: Pick<Request, 'what' | 'details'>): Request['details'] {
	const { what, details } = request;
	if (fitsRow(request)) return details.filter(line => line.value !== what);
	return details.some(line => line.value.startsWith(what)) ? details : [{ label: 'For', value: what }, ...details];
}
/** The notes as people read them, without the line each row got when it was copied from the old base. */
export const readableNotes = (notes: string) => notes.replace(/^Copied from the Ops Hub on .*(\n|$)/gm, '').trim();

/** Made-up requests, for the example accounts and the browser-only demo. */
export const EXAMPLES: Request[] = [
	{
		id: 'example-1', kind: 'reimbursement', name: 'Priya Raman', email: 'praman@mit.edu', what: 'Dumplings for the member meeting', amount: 86.4, sent: '2026-12-18T21:10:00Z', status: 'New', notes: '',
		details: [{ label: 'Event', value: 'Member Meeting' }, { label: 'Expense date', value: '2026-12-17' }, { label: 'Payment', value: 'Bank transfer' }], files: [{ name: 'receipt.svg', url: '/images/maia.svg' }]
	},
	{
		id: 'example-2', kind: 'travel', name: 'Jonah Abiola', email: 'jabiola@mit.edu', what: 'EAG Bay Area 2027', amount: 640, by: '2027-01-08', sent: '2026-12-15T16:00:00Z', status: 'New', notes: '',
		details: [
			{ label: 'Where', value: 'San Francisco, USA' }, { label: 'Dates', value: '2027-02-12 to 2027-02-14' }, { label: 'Registration', value: 'Accepted; not yet registered' },
			{ label: 'Why they want to go', value: 'To meet people working on evaluations and to find a summer research mentor. I am not presenting.' },
			{ label: 'What MAIA would pay for', value: 'Transportation, Accommodation' }, { label: 'Whole trip', value: '$940' },
			{ label: 'Cost breakdown', value: 'Flights $420\nHostel, three nights $220\nRegistration $300, covered by EAG' }, { label: 'Can pay upfront', value: 'Yes, I can pay and get reimbursed' }
		], files: []
	},
	{
		id: 'example-3', kind: 'compute', name: 'Wen Zhao', email: 'wzhao@mit.edu', what: 'RunPod GPUs, Claude API', amount: 300, sent: '2026-12-19T14:30:00Z', status: '', notes: '',
		details: [{ label: 'Use', value: 'Training sparse autoencoders on a 2B model for the interpretability project.' }, { label: 'Needed until', value: '2027-01-31' }], files: []
	},
	{
		id: 'example-6', kind: 'compute', name: 'Noor Haddad', email: 'nhaddad@mit.edu', what: 'I want to rent GPUs by the hour for a paper replication, since the shared cluster is full most evenings and the queue is longer than my runs.', amount: 1500, sent: '2025-12-01T14:30:00Z', status: '', notes: '',
		details: [{ label: 'Use', value: 'I want to rent GPUs by the hour for a paper replication, since the shared cluster is full most evenings and the queue is longer than my runs.' }, { label: 'Needed until', value: '2025-12-31' }], files: []
	},
	{
		id: 'example-4', kind: 'reimbursement', name: 'Theo Lindqvist', email: 'tlindq@mit.edu', what: 'Posters for the speaker event', amount: 42, sent: '2026-12-10T18:00:00Z', status: 'Approved', notes: '2026-12-11, Maya Okafor: Approved',
		details: [{ label: 'Event', value: 'Speaker Event' }, { label: 'Expense date', value: '2026-12-09' }, { label: 'Payment', value: 'PayPal' }, { label: 'PayPal email', value: 'tlindq@example.org' }], files: []
	},
	{
		id: 'example-5', kind: 'reimbursement', name: 'Hana Sato', email: 'hsato@mit.edu', what: 'Snacks for the office', amount: 31.75, sent: '2026-11-20T18:00:00Z', status: 'Paid', notes: '2026-11-21, Daniel Reyes: Approved\n2026-11-24, Kofi Mensah: Marked as paid',
		details: [{ label: 'Event', value: 'Office Supplies and Snacks' }, { label: 'Payment', value: 'Bank transfer' }], files: []
	},
	{
		id: 'example-7', kind: 'support', name: 'Priya Raman', email: 'praman@mit.edu', what: 'Portal bug report', amount: null, sent: '2026-12-21T15:05:00Z', status: 'New', notes: '',
		details: [{ label: 'Details', value: 'The Events page stays blank on my phone until I reload it.\niPhone 13, Safari.' }], files: [{ name: 'screenshot.svg', url: '/images/maia.svg' }]
	},
	{
		id: 'example-8', kind: 'support', name: 'Theo Lindqvist', email: 'tlindq@mit.edu', what: 'Account email change, Portal feature request', amount: null, sent: '2026-12-19T20:40:00Z', status: 'In progress', notes: '',
		details: [{ label: 'New sign-in email', value: 'tlindq@example.org' }, { label: 'Details', value: 'Could events show which room they are in on the list itself?' }], files: []
	}
];
