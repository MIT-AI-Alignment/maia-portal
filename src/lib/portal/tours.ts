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
			{ at: 'card:To do', title: 'Start here', text: 'Everything waiting on you. Press the button on a line to deal with it, or Dismiss to clear it.' },
			{ at: 'card:Your hours', title: 'Your hours', text: 'What you have logged on your projects. AISF sessions you run are counted for you.' },
			{ at: '[data-tour="schedule"]', title: 'Your schedule', text: 'The next two weeks of events and your sessions. Click a day in the calendar to see just that day.' },
			{ at: 'card:MAIA calendars', title: 'MAIA calendars', text: 'Add to my calendar subscribes your Google Calendar to a MAIA calendar.' },
			{ at: '[data-tour="around"]', title: 'What others are doing', text: 'Recent project activity and forum posts from everyone else.' },
			{ at: side('/portal/projects/'), title: 'The menu', text: 'Shared pages are at the top. Projects you are on appear below, each with its own pages.' },
			{ at: '.p-user', title: 'Your account', text: 'Write a short bio here. It is what people see when they click your name.' },
			{ at: '[data-tour="guide"]', title: 'This guide', text: 'Every page has one. Press Guide whenever you want it again.' }
		]
	},
	{
		id: 'projects', on: (path, search) => path === '/portal/projects/' && !search.get('view'),
		steps: [
			{ at: '.p-main .cards li, .p-main ul li .card', title: 'A project', text: 'Each card shows who leads it, who is on it, the hours logged and how they fell over the last eight weeks. Click it to open the project.' },
			{ at: '.p-main .see', title: 'Who can see it', text: 'This tag says who the project is visible to: members and up, organizers and exec, or exec only.' },
			{ at: '.p-head .p-btn.primary', title: 'Start something', text: 'Anyone can propose a project. It appears once an exec approves it.' }
		]
	},
	{
		id: 'activity', on: (path, search) => path === '/portal/projects/' && search.get('view') === 'activity',
		steps: [
			{ at: '[data-tour="hours"]', title: 'Hours by week', text: 'One row per project, one column per week. A darker cell means more hours. Click a cell to see what was logged.' },
			{ at: '[data-tour="log"]', title: 'Everything logged', text: 'Every entry from every project, newest first. Narrow it to a project or a person.' },
			{ at: '.p-main .p-tabs', title: 'Two views', text: 'Projects lists the projects. Activity is this page.' }
		]
	},
	{
		id: 'project', on: (path, search) => /^\/portal\/projects\/[^/]+\/$/.test(path) && !search.get('page'),
		steps: [
			{ at: '.p-main .p-head', title: 'The project', text: 'Its name, who can see it and its Slack channel. Conversation about the project happens in that channel, not here.' },
			{ at: 'card:People', title: 'Who is on it', text: 'Leads first, then contributors, with the hours each has logged. Click a name for their profile.' },
			{ at: 'card:Log activity', title: 'Log what you did', text: 'A few words, the hours and the date. “week 7 curriculum” is enough.' },
			{ at: 'card:Activity', title: 'Activity', text: 'Everything logged on this project, newest first.' },
			{ at: 'card:Pages', title: 'Pages', text: 'Overview describes the project. Leads can add notes, tables, forms and charts.' },
			{ at: 'card:Settings', title: 'Settings', text: 'Leads set the name, symbol, Slack channel, visibility and who can join.' }
		]
	},
	{
		id: 'sessions', on: (path, search) => path === '/portal/aisf/' && (search.get('view') ?? 'sessions') === 'sessions',
		steps: [
			{ at: '.p-main .pick', title: 'Pick the session', text: 'Choose your cohort and the week. It opens on this week.' },
			{ at: 'card:Attendance', title: 'Take attendance', text: 'Press Present or Excused on each card. Leave a fellow unmarked if they did not come. Press the same button again to undo.' },
			{ at: '.p-main .star', title: 'Standouts', text: 'Star a fellow who stood out and write a few words. Reviewers see it when the fellow applies for membership.' },
			{ at: '.p-main .away', title: 'Away this week', text: 'Grayed cards are fellows at another cohort this week. Their facilitators mark them.' },
			{ at: 'card:Facilitator', title: 'Cannot make it?', text: 'Press Ask for cover and another facilitator can take it.' }
		]
	},
	{
		id: 'cohorts', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'cohorts',
		steps: [
			{ at: '.p-main .pick', title: 'One cohort, all term', text: 'Pick a cohort to follow it week by week.' },
			{ at: 'card:Ratings by week', title: 'Ratings', text: 'Content is about the readings. Facilitation is discussion quality and enjoyment together. Only AISF directors see this.' },
			{ at: '.p-main .p-table', title: 'Attendance', text: 'Each fellow across the weeks: attended, make-up, excused or standout.' },
			{ at: 'card:Standouts', title: 'Standouts', text: 'What facilitators wrote about fellows who stood out.' }
		]
	},
	{
		id: 'insights', on: (path, search) => path === '/portal/aisf/' && search.get('view') === 'insights',
		steps: [
			{ at: '.p-main .facts', title: 'The term in numbers', text: 'How many fellows came to most sessions, and how many have drifted away.' },
			{ at: '.p-main .switch', title: 'Content or facilitation', text: 'Switch between how the readings were rated and how the sessions were run.' },
			{ at: '.p-main .heat', title: 'Cohort by week', text: 'Darker is better. Click a cohort in the table above to follow it through the term.' }
		]
	},
	{
		id: 'people', on: path => path === '/portal/people/',
		steps: [
			{ at: '.p-main .tools', title: 'Find someone', text: 'Search by name, course or anything in their bio, or filter by role.' },
			{ at: '.p-main .p-who', title: 'Profiles', text: 'Click any name, here or anywhere else, to see their bio, titles and what they have done at MAIA.' },
			{ at: '.p-main .unlock', title: 'Changing roles', text: 'Roles and titles are locked. Exec press Edit roles to change them, then Done editing.' }
		]
	},
	{
		id: 'membership', on: path => path === '/portal/membership/',
		steps: [
			{ at: '.p-main button.row', title: 'Open an application', text: 'Click a row to read the answers. Passages an AI check flagged are highlighted in orange.' },
			{ at: '.p-main .p-card header', title: 'Filter', text: 'Search, or show only the ones waiting for your review.' }
		]
	},
	{
		id: 'forum', on: path => path === '/portal/forum/',
		steps: [
			{ at: '.p-main .posts', title: 'Posts', text: 'Longer writing that people come back to. Quick conversation belongs in Slack.' },
			{ at: '.p-head .p-btn', title: 'Write one', text: 'Members can start a post. Inside a post, select any text to react to it or leave a margin note.' }
		]
	},
	{
		id: 'forecasts', on: path => path === '/portal/forecasts/',
		steps: [
			{ at: '.p-main .track', title: 'Give a probability', text: 'Set how likely you think each open question is. You can change it until the question closes.' },
			{ at: 'card:Your record', title: 'Your record', text: 'How your forecasts have done on questions that have resolved.' },
			{ at: 'card:Leaderboard', title: 'Leaderboard', text: 'Compares you with others on the same questions. It ranks you after five of yours resolve.' }
		]
	},
	{
		id: 'meet', on: path => path === '/portal/meet/',
		steps: [
			{ at: 'card:When you can meet', title: 'Say when you are free', text: 'Set this once. One-on-ones, weekly pairs and dinners are scheduled from it.' },
			{ at: 'card:Book a one-on-one', title: 'Ask someone', text: 'Pick a person and a time to ask for a one-on-one.' },
			{ at: 'card:Weekly pairs', title: 'Weekly pairs', text: 'Opt in to be paired with one new person each week.' },
			{ at: 'card:Big and Little', title: 'Big and Little', text: 'Ask for a Big, or offer to be one.' }
		]
	},
	{
		id: 'events', on: path => path === '/portal/events/',
		steps: [{ at: '.p-main .p-card', title: 'Events', text: 'Upcoming events you can see. RSVP so organizers know the numbers, and change it if your plans change.' }]
	},
	{
		id: 'handbook', on: path => path === '/portal/handbook/',
		steps: [
			{ at: '.p-main nav', title: 'Contents', text: 'Chapters are grouped. Click a group to fold it. The open chapter lists its sections.' },
			{ at: '.p-main article', title: 'The chapter', text: 'How MAIA works, in plain words. Lines marked “To be confirmed by exec” are not settled yet.' },
			{ at: '.p-main .top .p-btn', title: 'Where it is written', text: 'Each chapter is a Google Doc. Edit it there and the text here is refreshed from it.' }
		]
	},
	{
		id: 'checks', on: path => path === '/portal/checks/',
		steps: [{ at: '.p-main .p-card', title: 'What needs fixing', text: 'Problems come first. Click a line to go to the page where you can fix it.' }]
	}
];

export const tourFor = (path: string, search: URLSearchParams) => TOURS.find(tour => tour.on(path, search));
