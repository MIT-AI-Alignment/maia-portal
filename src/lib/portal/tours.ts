// The guide for each page: a few steps, each pointing at one part of the screen.
// A step's `at` is a CSS selector, or `card:Heading` for the card under that heading.
// A step whose part is not on the screen (no access, nothing there yet) is skipped.
export type Step = { at: string; title: string; text: string };
export type Tour = { id: string; on: (path: string, search: URLSearchParams) => boolean; steps: Step[] };

const side = (href: string) => `.p-side nav a[href="${href}"]`;

export const TOURS: Tour[] = [
	{
		id: 'dashboard', on: path => path === '/portal/',
		steps: [
			{ at: 'card:To do', title: 'To do', text: 'What is waiting on you. The button on each line takes you to it. Dismiss removes the line.' },
			{ at: 'card:Polls and forecasts', title: 'Polls and forecasts', text: 'Open polls and forecasting questions. The arrow at the end of a card’s heading collapses it.' },
			{ at: 'card:Forum', title: 'Forum', text: 'Recent forum comments and margin notes. The list scrolls, and Show all opens it in full. The Recent tab on Projects has the latest project logs.' },
			{ at: '[data-tour="schedule"]', title: 'Calendar and events', text: 'What is coming up, with your sessions. Click a day on the calendar to see that day. MAIA calendars adds a calendar to your own.' },
			{ at: side('/portal/projects/'), title: 'Sidebar', text: 'Shared pages are at the top. Below them, Activities (AISF and member meetings) and Projects, each opening a page that lists them all.' },
			{ at: '.p-user', title: 'Account', text: 'Your bio, year, course and contact details, your check-in QR code, and Sign out at the bottom.' },
			{ at: '[data-tour="guide"]', title: 'Guide', text: 'Opens this walkthrough for the page you are on.' }
		]
	},
	{
		id: 'projects', on: (path, search) => path === '/portal/projects/' && !search.get('view'),
		steps: [
			{ at: '.p-main .cards li, .p-main ul li .card', title: 'Project card', text: 'Leads, contributors, hours logged and the last eight weeks. Click the name to open the project.' },
			{ at: '.p-main .see', title: 'Visibility', text: 'Who can see the project: members, organizers, or exec only.' },
			{ at: '.p-head .p-btn.primary', title: 'Propose a project', text: 'Anyone can propose one. An exec approves it before it appears.' }
		]
	},
	{
		id: 'activity', on: (path, search) => path === '/portal/projects/' && search.get('view') === 'activity',
		steps: [
			{ at: '[data-tour="hours"]', title: 'Hours by week', text: 'A row per project and a column per week. Darker means more hours. Click a cell to see its entries.' },
			{ at: '[data-tour="log"]', title: 'All entries', text: 'Every entry from every project, newest first. Filter by project or person.' },
			{ at: '.p-main .p-tabs', title: 'Tabs', text: 'Projects lists the projects. Summary is this page. Recent is every new entry, newest first.' }
		]
	},
	{
		id: 'project', on: (path, search) => /^\/portal\/projects\/[^/]+\/$/.test(path) && !search.get('page'),
		steps: [
			{ at: '.p-main .p-head', title: 'Project', text: 'Its name and who can see it.' },
			{ at: 'card:Overview', title: 'Overview', text: 'What the project is, its Slack channel and Drive folder, and its notes. Its Edit button changes the name, description, notes, symbol and links. Talk about the project in that channel.' },
			{ at: 'card:People', title: 'People', text: 'Leads, then contributors, with hours logged. Click a name for their profile.' },
			{ at: 'card:Log activity', title: 'Log activity', text: 'A few words, the hours and the date. “week 7 curriculum” is enough. AISF facilitation has no form: its hours are counted automatically.' },
			{ at: 'card:Activity', title: 'Activity', text: 'Everything logged on this project, newest first.' },
			{ at: 'card:Pages', title: 'Pages', text: 'The project’s other pages. They are also under the project in the sidebar.' },
			{ at: 'card:Settings', title: 'Settings', text: 'Leads choose who can see the project, who can join, whether people can add themselves as viewers, and who can open each page.' }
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
			{ at: '.p-main .tools', title: 'Search and filters', text: 'Search by name, course or bio. Filter by role, and by active, inactive or alum.' },
			{ at: '.p-main .p-who', title: 'Names', text: 'Click a name, here or on any page, for the person’s bio, titles and roles.' },
			{ at: '.p-main .unlock', title: 'Edit roles', text: 'Exec only. Press Edit roles to change roles and titles, then Done editing.' }
		]
	},
	{
		id: 'membership', on: path => path === '/portal/membership/',
		steps: [
			{ at: '.p-main button.row', title: 'Application', text: 'Click a row to read the answers. Text flagged by the AI-writing check is highlighted in orange.' },
			{ at: '.p-main .p-card header', title: 'Search and filter', text: 'Search by name, or show only the applications waiting for your review.' }
		]
	},
	{
		id: 'forum', on: path => path === '/portal/forum/',
		steps: [
			{ at: '.p-main .posts', title: 'Posts', text: 'Articles people posted. Open one to comment, highlight passages and react.' },
			{ at: '.bar', title: 'Articles and Polls', text: 'Members can post articles. In a post, select text to react to it or add a margin note. Polls has questions with a few answers; anyone can ask one.' }
		]
	},
	{
		id: 'forecasts', on: path => path === '/portal/forecasts/',
		steps: [
			{ at: '.p-main .track', title: 'Your forecast', text: 'Set a probability for each open question. You can change it until the question closes.' },
			{ at: '.bar', title: 'Open and Resolved', text: 'Open has the questions still taking forecasts. Resolved has the settled ones with your score on each.' },
			{ at: 'card:Your record', title: 'Your record', text: 'How your forecasts did on resolved questions.' },
			{ at: 'card:Leaderboard', title: 'Leaderboard', text: 'Compares forecasters on the same questions. You are ranked after five of yours resolve.' }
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
			{ at: '.p-main .entry', title: 'Entries', text: 'One for each project, role or term of AISF. Click one to see its details and a button that opens its page.' }
		]
	},
	{
		id: 'meetings', on: path => path === '/portal/meetings/',
		steps: [
			{ at: 'card:Upcoming', title: 'Upcoming', text: 'Member meetings on the schedule. Register for a section where one is offered.' },
			{ at: 'card:Yours', title: 'Yours', text: 'Meetings you were checked in at this month, out of the two expected of an active member, and the three months before.' },
			{ at: 'card:Active members', title: 'Active members', text: 'Organizers only. Every active member’s count for this month and last, lowest first.' },
			{ at: '.p-head .p-btn.primary', title: 'Add member meeting', text: 'Puts a member meeting on the schedule: its topic, when, the sections and the reading list.' }
		]
	},
	{
		id: 'events', on: path => path === '/portal/events/',
		steps: [{ at: '.p-main .p-card', title: 'Events', text: 'Events you can see. RSVP so organizers have a count, and change it if your plans change.' }]
	},
	{
		id: 'handbook', on: path => path === '/portal/handbook/',
		steps: [
			{ at: '.p-main .p-tabs', title: 'Documents', text: 'The handbook is three documents: Operations, Roles and expectations, and Community health.' },
			{ at: '.p-main nav', title: 'Chapters', text: 'The chapters of the open document. The open chapter lists its sections.' },
			{ at: '.p-main article', title: 'Chapter', text: 'Lines marked “To be confirmed by exec” are not settled yet.' },
			{ at: '.p-main .top .p-btn', title: 'Open in Google Docs', text: 'Each document is a Google Doc. Edits made there are copied here when the handbook is refreshed.' }
		]
	},
	{
		id: 'checks', on: path => path === '/portal/checks/',
		steps: [{ at: '.p-main .p-card', title: 'Checks', text: 'Problems are listed first. Click a line to open the page where it is fixed.' }]
	}
];

export const tourFor = (path: string, search: URLSearchParams) => TOURS.find(tour => tour.on(path, search));
