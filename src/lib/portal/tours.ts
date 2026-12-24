// The guide for each page: a few steps, each pointing at one part of the screen.
// A step's `at` is a CSS selector, or `card:Heading` for the card under that heading.
// A step whose part is not on the screen (no access, nothing there yet) is skipped.
import { writable } from 'svelte/store';

/** `answer` is shown on the first forecast of its kind while the step is up, if it has none yet, as places on its scale. Nothing is saved. */
export type Step = { at: string; title: string; text: string; answer?: { kind: 'chance' | 'number'; at: number[] } };
/** The example answer on show. */
export const example = writable<Step['answer']>(undefined);
const SAMPLE: Step['answer'] = { kind: 'number', at: [0.25, 0.4, 0.68] };
export type Tour = { id: string; on: (path: string, search: URLSearchParams) => boolean; steps: Step[] };

const side = (href: string) => `.p-side nav a[href="${href}"]`;

export const TOURS: Tour[] = [
	{
		id: 'dashboard', on: path => path === '/portal/',
		steps: [
			{ at: '.home .next', title: 'Next event', text: 'When and where it is, who is going, and where to sign up.' },
			{ at: '.home .todo', title: 'To do', text: 'What is waiting on you.' },
			{ at: '.home .coming', title: 'Coming up', text: 'The events after that.' },
			{ at: '.p-main .feed', title: 'Feed', text: 'What happened at MAIA, newest first. Keep scrolling for older ones.' },
			{ at: side('/portal/projects/'), title: 'Projects', text: 'What MAIA is working on.' },
			{ at: '.p-user', title: 'Account', text: 'Your bio, year, course and contact details, your check-in QR code, and Sign out at the bottom.' },
			{ at: '[data-tour="guide"]', title: 'Guide', text: 'Opens this walkthrough for the page you are on.' }
		]
	},
	{
		id: 'projects', on: (path, search) => path === '/portal/projects/' && !search.get('view'),
		steps: [
			{ at: '.p-main .cards li, .p-main ul li .card', title: 'Project card', text: 'What it is and who is on it. Click the name to open the project.' },
			{ at: '[data-tour="help"]', title: 'Help out', text: 'Offer to help with a project. Exec read the form and get back to you.' },
			{ at: '.p-head .p-btn.primary', title: 'Propose a project', text: 'Any organizer can propose one. An exec approves it before it appears.' }
		]
	},
	{
		id: 'activity', on: (path, search) => path === '/portal/projects/' && ['briefs', 'activity'].includes(search.get('view') ?? ''),
		steps: [
			{ at: '[data-tour="status"]', title: 'Briefs', text: 'Every project’s Biweekly Briefs, two sets a month. Press the heart on one you like.' },
			{ at: '.p-main .p-tabs', title: 'Tabs', text: 'Projects lists the projects. Briefs is this page. Updates has what each project posts in between.' }
		]
	},
	{
		id: 'updates', on: (path, search) => path === '/portal/projects/' && ['updates', 'recent'].includes(search.get('view') ?? ''),
		steps: [
			{ at: '[data-tour="updates"] .write', title: 'Post an update', text: 'Pick a project and say what happened. For AISF and Member Meetings, pick what it is about too. Atlas posts it in that Slack channel and copies it into the project’s Google Doc.' },
			{ at: '.p-main .p-tabs', title: 'Tabs', text: 'Briefs has the summary every project writes twice a month. Updates is this page.' }
		]
	},
	{
		id: 'project', on: (path, search) => /^\/portal\/projects\/[^/]+\/$/.test(path) && !search.get('page'),
		steps: [
			{ at: '.p-main .p-head', title: 'Project', text: 'Its name, and buttons to join, leave or archive it.' },
			{ at: 'card:Overview', title: 'Overview', text: 'What the project is, its Slack channels, Drive folders and Google Docs, and its notes. Its Edit button changes the name, description, notes, symbol and links. Talk about the project in that channel.' },
			{ at: 'card:Biweekly Briefs', title: 'Biweekly Briefs', text: 'A short brief from the project’s leads, due on the 7th and 21st. Anyone can heart one, and anyone on the project can write it. Atlas posts in the project’s Slack channel when one is late.' },
			{ at: 'card:Updates', title: 'Updates', text: 'Anything the project’s people want to say on any day. Atlas posts each one in the team’s Slack channel and copies it into the project’s Google Doc.' },
			{ at: 'card:People', title: 'People', text: 'Leads, then contributors, with hours logged. Click a name for their profile. Leads and exec add people, answer requests to join, and choose who leads and who is the point of contact.' },
			{ at: 'card:Log activity', title: 'Log activity', text: 'A few words, the hours and the date. “week 7 curriculum” is enough. AISF facilitation has no form: its hours are counted automatically.' },
			{ at: 'card:Activity', title: 'Activity', text: 'Everything logged on this project, newest first.' },
			{ at: 'card:Pages', title: 'Pages', text: 'The project’s other pages. They are also under the project in the sidebar.' },
		]
	},
	{
		id: 'fellowship', on: (path, search) => path === '/portal/aisf/' && !search.get('view'),
		steps: [
			{ at: 'card:Weekly attendance and feedback', title: 'Each week', text: 'After each session, rate it and say what you took away. Pick the week at the top to answer for an earlier one.' },
			{ at: 'card:Cohort', title: 'Your cohort', text: 'When and where it meets, and who runs it.' },
			{ at: 'card:Going to another session', title: 'Another session', text: 'If you can’t make your own session, pick another cohort’s that week. Its facilitators are told.' },
			{ at: '.p-main a.out[href$="/aisf/"]', title: 'Curriculum', text: 'The readings for every week.' }
		]
	},
	{
		id: 'board', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'attendance' && search.get('tab') === 'facilitators',
		steps: [
			{ at: '.p-main .board', title: 'Sessions this week', text: 'Each card is a session: its facilitators, whether each has said they can make it, and who is covering the session.' },
			{ at: '.p-main .request', title: 'Your sessions', text: 'On your own cards, say Can make it or Can’t make it beside your name. If the session needs someone else, press Request cover at the foot. On anyone else’s, press Offer cover. Once a facilitator asks for cover, whoever offered is covering. Arrange the details on Slack.' }
		]
	},
	{
		id: 'sessions', on: (path, search) => path === '/portal/aisf/' && (search.get('view') ?? 'attendance') === 'attendance' && (search.get('tab') ?? 'fellows') === 'fellows',
		steps: [
			{ at: '.p-main .p-tabs[aria-label="Attendance"]', title: 'Tabs', text: 'Fellows is one session to mark, with its cohort’s whole term below. Facilitators is who can make each session and who is covering. Exec and AISF leads also get Everyone, every fellow across cohorts. Overview is every session’s numbers for a week.' },
			{ at: '.p-main .pick', title: 'Cohort and week', text: 'Choose the cohort and the week. It opens on the current week.' },
			{ at: 'card:Attendance', title: 'Attendance', text: 'Press Present (Make-up for a visitor) or Absent for each fellow, and star anyone who stood out. Press again to undo.' },
			{ at: '.p-main .star', title: 'Standouts', text: 'Star a fellow who stood out. Say why in the list under the cards. Reviewers read this when the fellow applies for membership.' },
			{ at: '.p-main .away', title: 'Away', text: 'Grayed cards are fellows at another cohort this week. That cohort’s facilitators mark them.' },
			{ at: 'card:Facilitator', title: 'Availability', text: 'Whether each facilitator can make it, and who is covering. Availability and cover opens the Facilitators tab.' }
		]
	},
	{
		id: 'feedback', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'feedback' && !['summary', 'term'].includes(search.get('tab') ?? ''),
		steps: [
			{ at: '.p-main .bar', title: 'Filters', text: 'Every session you can see, newest first. Narrow it to one week or one cohort if you like.' },
			{ at: '.p-main .cards', title: 'Sessions', text: 'Each card is a session: how many fellows answered and the average ratings. Click a card to read what they wrote.' }
		]
	},
	{
		id: 'term', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'feedback' && ['summary', 'term'].includes(search.get('tab') ?? ''),
		steps: [
			{ at: '.p-main .pick', title: 'Cohort', text: 'Pick a cohort to see its feedback week by week. Facilitators see their own cohorts; AISF directors and exec see all.' },
			{ at: 'card:Ratings by week', title: 'Ratings by week', text: 'Content is the readings rating. Facilitation is discussion and enjoyment together.' },
			{ at: 'card:Standouts', title: 'Standouts', text: 'What facilitators wrote about fellows who stood out.' }
		]
	},
	{
		id: 'insights', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'insights',
		steps: [
			{ at: '.p-main .facts', title: 'Totals', text: 'Fellows, how many came to most sessions, how many missed the last two and how many never came.' },
			{ at: '.p-main .switch', title: 'Content or facilitation', text: 'Switches the ratings shown between the readings and the sessions.' },
			{ at: '.p-main .heat', title: 'Cohort by week', text: 'Darker is a higher rating. Click a cohort in the table above to open it.' }
		]
	},
	{
		id: 'people', on: path => path === '/portal/people/',
		steps: [
			{ at: '.p-main .tools', title: 'Search and filters', text: 'Search by name, course or bio. Filter by role, and by active, affiliate or alum.' },
			{ at: '.p-main .p-who', title: 'Names', text: 'Click a name, here or on any page, for the person’s bio, titles and roles.' },
			{ at: '.p-main .unlock', title: 'Edit roles', text: 'Exec only. Press Edit roles to change roles and titles, then Done editing.' }
		]
	},
	{
		id: 'membership', on: path => path === '/portal/membership/',
		steps: [
			{ at: '.p-main .row', title: 'Application', text: 'Click a row to read the answers. Text flagged by the AI-writing check is highlighted in orange.' },
			{ at: '.p-main .row .p-who', title: 'Names', text: 'Click a name for what they have done with MAIA and how much of it they came to.' },
			{ at: '.p-main .p-card header', title: 'Search and filter', text: 'Search by name, or show only the applications waiting for your review.' }
		]
	},
	{
		id: 'forum', on: (path, search) => path === '/portal/forum/' && search.has('set'),
		steps: [
			{ at: '.answer[data-kind="chance"]', title: 'Yes or no', text: 'Drag the knob to the probability you give to yes. The curves show the points you would get for yes and for no.', answer: { kind: 'chance', at: [0, 0.72, 0] } },
			{ at: '.answer[data-kind="number"] .track', title: 'Numbers', text: 'Drag the round knob to your median, then the two ends so that you are 80% sure the answer falls between them.', answer: SAMPLE },
			{ at: '.answer[data-kind="number"] .three', title: 'Exact values', text: 'Or click an underlined number and type it.', answer: SAMPLE },
			{ at: '.answer[data-kind="number"] .plot', title: 'Your curve', text: 'Point at the curve to see the points you would get for each answer. Above the dashed line you gain points, and below it you lose them.', answer: SAMPLE },
			{ at: '.p-main .beside .p-card', title: 'How far you are', text: 'Answers save when you let go. Answer all of them to be ranked. You can change them until this forecast set closes.' }
		]
	},
	{
		id: 'meet', on: path => path === '/portal/meet/',
		steps: [
			{ at: 'card:When you can meet', title: 'When you can meet', text: 'Set this once. One-on-ones, weekly pairs and dinners are scheduled from it.' },
			{ at: 'card:Book a one-on-one', title: 'Book a one-on-one', text: 'Pick a person and a time.' },
			{ at: 'card:Weekly pairs', title: 'Weekly pairs', text: 'Opt in to be paired with one person each week.' },
			{ at: 'card:Big and Little', title: 'Big and Little', text: 'Request a Big, or offer to be one.' }
		]
	},
	{
		id: 'history', on: (path, search) => path === '/portal/account/' && search.get('tab') === 'history',
		steps: [
			{ at: '.p-main .term', title: 'Terms', text: 'Newest first. The current term is marked “now”.' },
			{ at: '.p-main .entry', title: 'Entries', text: 'One for each program, and one for the events you were at that term. Click one to see its details.' }
		]
	},
	{
		id: 'meetings', on: path => path === '/portal/meetings/',
		steps: [
			{ at: 'card:Upcoming', title: 'Upcoming', text: 'Member meetings on the schedule. Register for a section where one is offered.' },
			{ at: 'card:Yours', title: 'Yours', text: 'Meetings you were checked in at this month, out of the two expected of an active member, and the three months before.' },
			{ at: 'card:Active members', title: 'Active members', text: 'Organizers only. Every active member’s count for this month and last, lowest first.' },
			{ at: '.p-head .p-btn.primary', title: 'Add member meeting', text: 'Any active member can put one on the schedule. Give it a title, a reading and topics; press the date, time or place to change it.' }
		]
	},
	{
		id: 'events', on: path => path === '/portal/events/',
		steps: [{ at: '.p-main .p-card', title: 'Events', text: 'Events you can see. RSVP so organizers have a count, and change it if your plans change.' }]
	},
	{
		id: 'checks', on: path => path === '/portal/checks/',
		steps: [{ at: '.p-main .p-card', title: 'Checks', text: 'Problems are listed first. Click a line to open the page where it is fixed.' }]
	}
];

export const tourFor = (path: string, search: URLSearchParams) => TOURS.find(tour => tour.on(path, search));
/** Every guide that fits the address. The page shown decides which of them has parts on the screen. */
export const toursFor = (path: string, search: URLSearchParams) => TOURS.filter(tour => tour.on(path, search));
