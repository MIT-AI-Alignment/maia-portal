// Handbook text shown at /portal/handbook/. This is a first draft written for the
// prototype so the pages have real shape; the exec board should replace or approve
// each document before the portal goes live. Edit the text here.

export type HandbookDoc = {
	id: string;
	title: string;
	summary: string;
	sections: { heading: string; text?: string[]; items?: string[] }[];
};

export const HANDBOOK_DRAFT = true;

export const HANDBOOK: HandbookDoc[] = [
	{
		id: 'member',
		title: 'Being a member',
		summary: 'What membership is, what it gives you, and what we ask in return.',
		sections: [
			{
				heading: 'What a member is',
				text: [
					'Members are the people MAIA is built around: students who have finished an introductory program or shown equivalent background, and who want to keep working on making AI go well. Membership is by application and is reviewed by the exec board.',
					'Membership is not a job. Nobody is counting your hours. It is a standing invitation to the community and its programs.'
				]
			},
			{
				heading: 'What you get',
				items: [
					'Member dinners, reading groups and retreats',
					'The member directory and one-on-ones with other members and organizers',
					'The job board, where you can pick up work that interests you',
					'Posting rights in the forum, and the monthly forecasting questions'
				]
			},
			{
				heading: 'What we expect',
				items: [
					'Show up to some things each term. If you RSVP, come, or change your RSVP.',
					'Take your one-on-one when you are paired, or say you are sitting this round out.',
					'Argue in good faith. Disagree with the claim, not the person.',
					'Keep member-only discussion, and anything said in confidence, inside MAIA.',
					'Tell an organizer if something is going wrong, for you or for someone else.'
				]
			},
			{
				heading: 'Becoming a member',
				text: [
					'AISF fellows can apply from their account page. Your account shows where the application stands: submitted, approved, or not approved this round. If it is not approved, you are welcome to apply again next term.'
				]
			}
		]
	},
	{
		id: 'organizer',
		title: 'Being an organizer',
		summary: 'What organizers are responsible for, and what comes with the role.',
		sections: [
			{
				heading: 'What an organizer is',
				text: [
					'Organizers run MAIA. Each organizer owns something: a program, an event series, a cohort, or a piece of operations. Every AISF facilitator is an organizer for the term they facilitate.',
					'Organizers are members first. Everything in “Being a member” applies.'
				]
			},
			{
				heading: 'What comes with it',
				items: [
					'Card access to the MAIA office',
					'Organizer planning meetings and the organizer pairing rounds',
					'Posting and leading job listings',
					'Attendance registers, event check-in, and aggregate fellowship feedback'
				]
			},
			{
				heading: 'What we expect',
				items: [
					'Own your thing end to end. If you cannot, hand it over early and say so plainly.',
					'Keep your job listings current: name the leads, name one point of contact, and post an update when something changes.',
					'Answer messages from members and fellows within a couple of days.',
					'Come to organizer meetings, or read the notes and reply.',
					'Treat attendance, feedback and application data as confidential. Use it to run the program and for nothing else.',
					'Leave the office as you would want to find it. You are responsible for any guest you let in.'
				]
			},
			{
				heading: 'Leading a job',
				text: [
					'A listing can have several leads. Exactly one of them is the point of contact, the person a helper should write to first. Leads post updates on the listing so helpers do not have to ask, and close it when the work is done.'
				]
			}
		]
	},
	{
		id: 'facilitator',
		title: 'Facilitating AISF',
		summary: 'What a facilitator commits to for the term.',
		sections: [
			{
				heading: 'The commitment',
				items: [
					'Run your cohort’s session every week of the term, having done the readings.',
					'Mark the attendance register after each session.',
					'Read your cohort’s aggregate feedback and adjust.',
					'Hold a one-on-one with each fellow during the term. Facilitator pairing rounds create these for you.',
					'Find cover from another facilitator if you cannot make a week, and tell your fellows in advance.'
				]
			},
			{
				heading: 'Fellows and privacy',
				text: [
					'Weekly feedback is shown to facilitators only in aggregate, and only once three or more fellows have answered. Do not try to work out who said what. Cohort switches and makeups are decided by the exec board, not by facilitators.'
				]
			}
		]
	},
	{
		id: 'card',
		title: 'Card access and the office',
		summary: 'Who gets card access and how the request moves.',
		sections: [
			{
				heading: 'Who has it',
				text: [
					'Card access to the MAIA office goes with the organizer role. Members and fellows use the office when an organizer is there, for example at dinners and reading groups.'
				]
			},
			{
				heading: 'How a request moves',
				items: [
					'Requested: opened when you become an organizer, or from your account page.',
					'Approved: an exec has signed off and passed your name on for activation.',
					'Active: your MIT ID opens the door.'
				]
			},
			{
				heading: 'When it ends',
				text: [
					'Access ends when you stop being an organizer. If your card stops working while your account says Active, tell an exec.'
				]
			}
		]
	}
];
