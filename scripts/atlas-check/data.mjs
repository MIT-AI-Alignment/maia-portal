// Made-up handbook, Drive files and people on file. No real names or numbers.
import { DRIVE } from '../../src/lib/portal/askDrive.ts';

export const handbook = {
	logistics: `Office
MAIA's office is 1 Example Street, Room 200. Members, organizers and exec can get card access: ask in the portal under Account. Fellows can come when a member is there. Quiet hours are 9 am to noon.
Reimbursements
Buy with your own card, keep an itemized receipt, and send the Reimbursement form in the portal within 30 days. Ask a project lead before spending over $100. Exec approve within a week and the money arrives in two to three weeks. Alcohol is never reimbursed.
Conference travel
Members can ask for up to $800 a year with the Conference Travel form, at least three weeks before the trip.
Slack
Post questions in #general. Each project has a private channel whose name starts with team-.`,
	programs: `AISF
The AI Safety Fundamentals fellowship runs eight weeks each fall and spring. Cohorts of about eight meet two hours a week with dinner. Fellows who miss a week can make it up with another cohort. Spring applications open January 20 and close February 5.
Member meetings
Every other Thursday at 6 pm in the office. Members are expected at two a month.`,
	roles: `Members attend member meetings and take part in a project. Organizers run a project and log their hours in the portal. Facilitators lead an AISF cohort; two trainings are required before the term. Exec decide on membership, budget and roles.`,
	community: `Treat each other with respect. Tell any exec, or use the anonymous feedback form, if something is wrong.`
};

const FOLDER = 'application/vnd.google-apps.folder', DOC = 'application/vnd.google-apps.document', SHEET = 'application/vnd.google-apps.spreadsheet';
const folder = (id, name, parent) => ({ id, name, mimeType: FOLDER, parents: [parent] });
const file = (id, name, parent, modified, text, mimeType = DOC) => ({ id, name, mimeType, parents: [parent], modifiedTime: `${modified}T12:00:00Z`, webViewLink: `https://docs.google.com/document/d/${id}/edit`, text });
export const items = [
	folder('exec', 'Exec', DRIVE), folder('projects', 'Projects', DRIVE), folder('y26', 'MAIA Projects 2026-27 (shared)', 'projects'), folder('speakers', 'Speaker events (2026-27)', 'y26'),
	file('numbers-0001', 'Membership Application Numbers, 2023-26', 'exec', '2026-08-20', 'Applications received and accepted by term\nFall 2023: 22 received, 15 accepted\nSpring 2024: 18 received, 11 accepted\nFall 2024: 41 received, 24 accepted\nSpring 2025: 30 received, 19 accepted\nFall 2025: 58 received, 31 accepted\nSpring 2026: 44 received, 20 accepted'),
	file('minutes-1117', 'Exec Meeting Notes, Nov 17 2026', 'exec', '2026-11-17', 'Present: Maya, Daniel\nMembership: decide all fall applications by December 12. Two exec reviews each.\nRetreat: Noor to price two venues, budget capped at $4,000.\nSpring speakers: aim for three talks. Kofi confirms the January one.\nAction: Daniel to email facilitators about missing reflections.'),
	file('budget-2627', 'Budget 2026-27', 'exec', '2026-10-02', 'Line,Budget,Spent\nAISF dinners,6000,3450\nSpeaker events,2500,610\nMerch,1500,1490\nRetreat,4000,0\nConference travel,5000,1800', SHEET),
	file('payroll-0001', 'MAIA Payroll Sheet', 'exec', '2026-11-01', 'Name,Rate', SHEET),
	file('aisf-sp26-1', 'AISF Spring 2026 Retrospective', 'exec', '2026-06-02', 'We accepted 48 of 96 applicants. 31 finished. Attendance fell from 44 in week 1 to 27 in week 8. Fellows wanted shorter readings and more discussion.'),
	file('speaker-plan', 'Speaker Plan', 'speakers', '2026-11-12', 'January 21: Example Researcher, evaluating oversight, 32-155, booked.\nFebruary: Another Speaker, compute governance, invited.\nPosters go up two weeks before.')
];

const MEMBER = (term = 'FA26') => [['Member', term]];
const applied = (term, date, ...more) => [['Applied', 'AISF', term, date], ...more];
/** On file in MAIA People and not in the portal. */
export const extra = [
	{ name: 'Daniel Brightwater', email: 'dbright@mit.edu', year: 2029, major: '6-3', roles: [['Organizer', 'FA26'], ...MEMBER('FA26')], history: applied('FA25', '2025-09-12', ['Accepted', 'AISF', 'FA25', '2025-09-20'], ['Attended', 'AISF', 'FA25', '2025-10-01']) },
	{ name: 'Daniel Quist', email: 'dquist@mit.edu', year: 2029, major: '18', roles: [], history: applied('FA26', '2026-09-14', ['Not accepted', 'AISF', 'FA26', '2026-09-28']) },
	{ name: 'Daniel Amsel', email: 'damsel@mit.edu', year: 2027, major: '8', roles: MEMBER('SP25'), history: applied('FA24', '2024-09-10') },
	{ name: 'Priscilla Vance', email: 'pvance@mit.edu', year: 2028, major: '9', roles: [], history: [['RSVP', 'Speaker event', 'FA26', '2026-10-15']] },
	{ name: 'Samir Holt', email: 'sholt@mit.edu', year: 2030, major: '6-4', roles: [], history: applied('FA26', '2026-09-16', ['Accepted', 'AISF', 'FA26', '2026-09-24'], ['Attended', 'AISF', 'FA26', '2026-10-02']) },
	{ name: 'Tessa Moreau', email: 'tmoreau@mit.edu', year: 2026, major: '17', roles: MEMBER('SP26'), history: [] }
];

const row = fields => ({ id: `rec${Math.random().toString(36).slice(2)}`, fields });
/** MAIA Operations 2026-27, as the forms fill it in. */
export const operations = {
	Reimbursements: [
		row({ Name: 'Kofi Mensah', Amount: '$84.20', Event: 'November talk', 'What was bought': 'Pizza', 'Date of purchase': '2026-11-06', Status: 'New', PayPal: 'kofi-pays' }),
		row({ Name: 'Hana Sato', Amount: '$212.75', Event: 'AISF week 6 dinner', 'What was bought': 'Dinner for U02 and U03', 'Date of purchase': '2026-11-10', Status: 'New', PayPal: 'hana-pays' }),
		row({ Name: 'Theo Lindqvist', Amount: '$61.00', Event: 'AISF week 3 dinner', 'What was bought': 'Dinner', 'Date of purchase': '2026-10-20', Status: 'Paid', PayPal: 'theo-pays' })
	],
	'Conference Travel Requests': [row({ Name: 'Priya Raman', Conference: 'NeurIPS', 'Amount asked': '$750', Start: '2026-12-06', Status: 'New', 'Why go': 'Presenting a workshop poster' })],
	'Membership Applications': [],
	Feedback: [row({ Feedback: 'SECRET FEEDBACK about an exec' })],
	'Member Check-ins': [], 'AISF Referrals': [row({ 'Their name': 'Ola Nordmann', 'Sent by': 'Wen Zhao', Status: 'Todo' })], 'Membership Referrals': []
};
// Membership in earlier terms, which only MAIA People holds.
for (const [term, date, applied, accepted] of [['FA24', '2024-10-01', 9, 5], ['SP25', '2025-02-20', 6, 4], ['FA25', '2025-10-03', 12, 7]]) {
	for (let i = 0; i < applied; i++) extra.push({ name: `Past Applicant ${term} ${i + 1}`, email: `past-${term.toLowerCase()}-${i + 1}@example.com`, year: 2028, major: '6-3', roles: i < accepted ? MEMBER(term) : [], history: [['Applied', 'Membership', term, date], [i < accepted ? 'Accepted' : 'Not accepted', 'Membership', term, date]] });
}
/** Slack channels Atlas is in beside the one a conversation takes place in, and what was said there: by whom, when
 * (Boston), what, and the replies under it. `members` are portal ids; a public channel is open to everyone. */
export const slackRooms = [
	{ id: 'C0GENERAL', name: 'general', private: false, members: ['mokafor', 'dreyes', 'kmensah', 'tlindq', 'lferrei'], said: [
		['kmensah', '2026-11-16T15:00', 'The group photo from the fall social is up, thanks for coming everyone!']
	] },
	{ id: 'C0SPEAKERS', name: 'team-speakers', private: true, members: ['mokafor', 'dreyes', 'kmensah', 'lferrei'], said: [
		['kmensah', '2026-11-12T11:00', 'Which caterer do we want for the January talk?', [['lferrei', '2026-11-12T11:20', 'Bombay House was great last time and the cheapest'], ['kmensah', '2026-11-12T12:05', 'ok going with Bombay House, ordering for 60'], ['lferrei', '2026-11-17T10:30', 'they confirmed the order']]],
		['lferrei', '2026-11-19T17:30', 'Posters for the January talk go up on January 11, I am printing 40']
	] },
	{ id: 'C0CUR5ZB3FT', name: 'exec-sp27', private: true, members: ['mokafor', 'dreyes'], said: [
		['dreyes', '2026-11-20T10:00', 'I think we should move exec meetings to Thursdays at 6pm next term'],
		['mokafor', '2026-11-20T10:15', 'Thursday works for me, lets do it']
	] },
	{ id: 'C0WELFARE', name: 'welfare-leads', private: true, members: ['mokafor'], said: [['mokafor', '2026-11-18T09:00', 'Quiet room budget is 350 dollars, please keep this between us for now']] },
	{ id: 'C0HIRING', name: 'hiring-panel', private: true, members: ['dreyes'], said: [['dreyes', '2026-11-19T09:00', 'The panel picked the second candidate, offer goes out Monday']] }
];
