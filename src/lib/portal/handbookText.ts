// Written by scripts/portal-handbook.mjs from the handbook's Google Doc. Edit the doc, not this file.
import type { HandbookDoc } from './handbook.ts';

export const HANDBOOK: HandbookDoc[] = [
	{
		"id": "welcome",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.0",
		"title": "MAIA handbook",
		"summary": "This handbook says how MAIA works: what we run, who does what, how to use the office and the portal, and how we treat each other. It is written for fellows, members and organizers. Last updated: December 2026",
		"sections": [
			{
				"heading": "The four documents",
				"items": [
					"Logistics and Operations: the office, card access, reimbursements and travel, Slack and the portal.",
					"Programs and Events: AI Safety Fundamentals, member meetings, the kinds of events we run, projects, and how to sign up.",
					"Roles and Responsibilities: fellows, members, organizers, facilitators and the exec board, and what each takes on.",
					"Community Health: what MAIA is for and how we treat each other."
				],
				"text": [
					"Each chapter is a tab on the left of its document."
				]
			},
			{
				"heading": "Where this comes from",
				"text": [
					"Where MAIA has not yet written its own policy, the text follows the AIST Member Handbook, the handbook of our sister group at Harvard."
				]
			}
		]
	},
	{
		"id": "office",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.4jnjqt9q0r79",
		"title": "Office policy",
		"summary": "The MAIA office is for MAIA work and MAIA events. We have limited space, and the rules below keep it usable for the people who need it.",
		"sections": [
			{
				"heading": "Who can be in the office",
				"items": [
					"Organizers have card access and can use the office at any time.",
					"Members and fellows can be in the office during MAIA events, or when an organizer is there and has let them in.",
					"The organizer who lets someone in is responsible for them until they leave.",
					"Nobody uses the office on their own without card access."
				]
			},
			{
				"heading": "While you are there",
				"items": [
					"Work at any free desk and use the monitors, keyboards and snacks.",
					"Keep the noise down so others can work. Take calls outside.",
					"Clean up after yourself. The last organizer to leave turns off the lights and checks the door is locked."
				]
			},
			{
				"heading": "Guests",
				"text": [
					"Guests come in only for a MAIA event that is open to them. Any other guest needs an exec's approval first. Never lend your card or prop the door open."
				]
			},
			{
				"heading": "The AISST office",
				"text": [
					"MAIA and AISST each have an office, and members of each group can use the other's. Ask an exec before your first visit to the AISST office."
				]
			}
		]
	},
	{
		"id": "card",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.no9epgw1m0p3",
		"under": "office",
		"title": "Card access",
		"summary": "Only organizers have card access to the MAIA office.",
		"sections": [
			{
				"heading": "Getting it",
				"text": [
					"A request opens for you when you become an organizer. You can also request it from your Account page in the portal."
				]
			},
			{
				"heading": "What each status means",
				"items": [
					"Requested: waiting for an exec to approve it.",
					"Approved: an exec has approved it and sent your name for activation.",
					"Active: your MIT ID opens the door."
				]
			},
			{
				"heading": "When it ends",
				"text": [
					"Your access ends when you stop being an organizer."
				]
			},
			{
				"heading": "If your card stops working",
				"text": [
					"If your account says Active and the door does not open, tell an exec."
				]
			}
		]
	},
	{
		"id": "travel",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.jfw7w77dkl5w",
		"title": "Reimbursements and travel",
		"summary": "",
		"sections": [
			{
				"heading": "Reimbursements",
				"text": [
					"If you spend money on something for MAIA, such as food for a member meeting or supplies for an event, keep the receipt and ask your project's lead how to submit it. If you are not sure the expense is covered, ask your lead or an exec before you spend."
				]
			},
			{
				"heading": "Conference travel",
				"text": [
					"If you are presenting AI safety research at a conference or workshop, or attending one that is clearly relevant to your work, ask an exec whether MAIA can help with registration, travel and lodging. Send the conference, the dates and a rough cost before you book."
				]
			},
			{
				"heading": "Compute",
				"text": [
					"If you are doing safety-related ML research and need compute, ask an exec."
				]
			}
		]
	},
	{
		"id": "portal",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.sz5enz5lcous",
		"title": "Slack and the portal",
		"summary": "",
		"sections": [
			{
				"heading": "Slack",
				"text": [
					"Slack is where MAIA talks: questions, planning, announcements and anything that needs a reply. Make sure you are in the MAIA Slack and can send and receive messages.",
					"Each project names its Slack channel at the top of its page in the portal."
				]
			},
			{
				"heading": "The portal",
				"text": [
					"The portal is at mitaialignment.org/portal. It keeps MAIA's records: who is on which project, what was done, attendance, applications and decisions. It has no messaging. The forum in the portal is for longer writing that people come back to."
				],
				"items": [
					"Using the portal: where things are and how to do the common tasks.",
					"How the portal is run: the rules built into the portal."
				]
			}
		]
	},
	{
		"id": "using",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.9om0g1xjnbtl",
		"under": "portal",
		"title": "Using the portal",
		"summary": "",
		"sections": [
			{
				"heading": "The dashboard",
				"text": [
					"The dashboard has three parts. Yours lists what is waiting on you and the hours you have logged. Schedule shows your next two weeks and the MAIA calendars. Around MAIA shows recent project activity and forum posts.",
					"The number next to Dashboard in the sidebar is the number of things waiting on you."
				]
			},
			{
				"heading": "The sidebar",
				"items": [
					"Shared pages are at the top, and your projects are below them.",
					"Drag the right edge to change the width. Double-click the edge to reset it.",
					"The switch at the bottom changes between light and dark."
				]
			},
			{
				"heading": "Getting help on a page",
				"items": [
					"Press Guide at the bottom of the sidebar for a short walk through the page you are on. It runs by itself the first time you open the dashboard.",
					"Hover over any button to see what it does.",
					"Click a person's name anywhere to see their profile."
				]
			},
			{
				"heading": "Your account",
				"text": [
					"The Profile tab of your Account page has your bio, year, course and contact details. The other tabs hold your notifications, links to the handbook and forms, appreciation and your history. Write a short bio, since it is what people see when they click your name."
				]
			},
			{
				"heading": "The forum",
				"items": [
					"Members can start posts. Everyone can read, react and comment.",
					"Select text in a post to react to it, add a margin note or quote it in a comment.",
					"A reaction (Agree, Disagree, Insightful, Crux, Unclear, Needs evidence) says what you think of a claim.",
					"The arrows on a comment are votes on whether it was worth reading, whichever side it took. A comment's score stops at -5.",
					"Karma is the total of the votes on your comments. It shows next to your name and has no other effect."
				]
			},
			{
				"heading": "Taking attendance (facilitators)",
				"items": [
					"Sessions opens on attendance. Mark each fellow Present or Excused. Leave a fellow unmarked if they did not come.",
					"A fellow who is at another cohort that week stays on your list, greyed out. Mark a visitor as Make-up.",
					"Star a fellow who stood out and write a few words about why."
				]
			},
			{
				"heading": "Missing a session (facilitators)",
				"text": [
					"Say so on the session page. The other facilitators are told, and one of them can cover it."
				]
			},
			{
				"heading": "Reviewing member applications",
				"items": [
					"An application shows the answers next to the applicant's AISF attendance, the facilitators' standout notes and other reviewers' comments.",
					"Pick a rating, add a comment if you have one, and press Save. You can change it later.",
					"If an application was checked for AI writing, the flagged passages are highlighted. Weigh it along with everything else."
				]
			},
			{
				"heading": "Forecasting",
				"items": [
					"Give a probability for each open question. You can change it until the question closes.",
					"Members can ask questions. Exec resolve them according to the question's wording.",
					"The leaderboard compares you with other forecasters on the same questions, so answering only easy questions does not help. You are ranked after five of your questions resolve."
				]
			},
			{
				"heading": "Meetups",
				"items": [
					"Set once when you can meet. One-on-ones, weekly pairs and group dinners are scheduled from it.",
					"Opt in to weekly pairs to meet one new person each week.",
					"You can ask for a Big or offer to be one."
				]
			},
			{
				"heading": "Calendars",
				"text": [
					"The dashboard lists the MAIA calendars you are allowed to see. Add to my calendar subscribes your own Google Calendar to one."
				]
			}
		]
	},
	{
		"id": "decisions",
		"book": "logistics",
		"doc": "1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k",
		"tab": "t.1y12tthic0ir",
		"under": "portal",
		"title": "How the portal is run",
		"summary": "",
		"sections": [
			{
				"heading": "Records here, conversation in Slack",
				"text": [
					"The portal keeps records and has no messaging. Where it needs to point at a conversation, it names the Slack channel."
				]
			},
			{
				"heading": "Checks",
				"text": [
					"The Checks page lists what is missing or set up wrong: projects without a lead or a Slack channel, channel names that do not exist in Slack, cohorts without a facilitator, and handbook chapters without a Google Doc. Only exec can see it.",
					"Checking channel names against Slack needs a Slack connection, which is not set up yet. Until then those lines say Not checked."
				]
			},
			{
				"heading": "Projects come first",
				"text": [
					"The portal's list of projects is the reference for how MAIA's work is organized. Airtable and Google Drive follow the same structure."
				]
			},
			{
				"heading": "Google Drive",
				"text": [
					"Each project has a folder in the MAIA shared drive. Organizers can edit the current year's folders and comment on earlier years. Folders are never shared with anyone who has the link."
				]
			},
			{
				"heading": "Airtable",
				"text": [
					"Forms write to Airtable, and the portal reads from it every ten minutes. Airtable is the record for membership applications."
				]
			},
			{
				"heading": "The handbook",
				"text": [
					"The handbook is four Google Docs with a tab for each chapter. The portal shows a copy of the text, so edit the doc and ask for the handbook to be refreshed."
				]
			},
			{
				"heading": "Who can see what",
				"items": [
					"A project is visible to members and up, to organizers, or to exec only. The Projects page shows which. Its people, activity and pages follow that setting, and a page can also be limited to leads and exec.",
					"Membership applications go to exec, and to facilitators for applicants from their own cohorts. Applicants cannot see reviews.",
					"Fellows' ratings and comments on the weekly form go to their cohort's facilitators and to the AISF co-leads.",
					"Everyone in the directory can see each person's past involvement by term: fellow, facilitator, member.",
					"Calendar events are shown by role: public, members, organizers, exec."
				]
			},
			{
				"heading": "Roles and titles",
				"text": [
					"Only exec can change someone's role or titles, from the People page after pressing Edit roles. A person who stops being an organizer loses their titles."
				]
			},
			{
				"heading": "Hours",
				"items": [
					"Each facilitator who runs an AISF session gets three hours for it without logging them. If someone covers the session, they get the hours.",
					"People on a project are reminded to log activity after ten days. Anyone who has logged nothing ten days after the reminder is marked inactive. Inactive people are not reminded."
				]
			},
			{
				"heading": "Reminders",
				"text": [
					"Reminders appear on the dashboard. Email and Slack reminders are not sent yet."
				]
			},
			{
				"heading": "Attendance",
				"items": [
					"A fellow is marked Present, Make-up (at another cohort's session) or Excused. There is no Absent mark.",
					"Make-ups do not need approval. The fellow picks the session, and both sets of facilitators are told."
				]
			},
			{
				"heading": "Reviewing applications",
				"items": [
					"Exec rate each application Strong accept, Accept, AISF accept, AISF apply, Defer, Reject, Distance or Interview.",
					"The final decision is recorded in Airtable and shown in the portal."
				]
			},
			{
				"heading": "AI-writing checks",
				"text": [
					"The written answers of new applications are sent to Pangram, which estimates how much was written by AI. The applicant's name and email are not sent. Each check costs money."
				]
			},
			{
				"heading": "Signing in",
				"items": [
					"You sign in with a link emailed to the address MAIA has for you. The session lasts six months on that browser.",
					"MIT single sign-on is planned as a second way in. People without MIT accounts will keep the emailed link."
				]
			}
		]
	},
	{
		"id": "programming",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.0",
		"title": "What MAIA runs",
		"summary": "AI Safety Fundamentals gets people up to speed. Member meetings, explainers, talks and workshops build on it, and projects are how organizers run all of it. Each program is a project in the portal. Its page says who leads it and names its Slack channel.",
		"sections": [
			{
				"heading": "Three kinds of events",
				"items": [
					"Talks: A faculty member or outside researcher presents to a large audience, followed by questions.: Open to MIT and usually the public",
					"Explainers: Lecture-style sessions that explain how the field works, such as what OpenAI or Hugging Face do.: The MAIA community, or fellows and members only",
					"Discussions: Small groups talk through a reading or a question. Everyone is expected to have done the reading and to take part.: Members only for member meetings. Other discussions say who can come."
				]
			},
			{
				"heading": "Who can come to what",
				"text": [
					"Every event in the portal calendar is marked public, members, organizers or exec. Fellow-only socials and events are marked in their description. If you are unsure whether you can bring someone, ask the event's lead."
				]
			}
		]
	},
	{
		"id": "aisf",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.wn7otrl8xcfa",
		"title": "AI Safety Fundamentals",
		"summary": "AISF is MAIA's introductory fellowship and how most members first join MAIA. It covers the basics of AI safety so that fellows can follow and take part in everything else MAIA runs.",
		"sections": [
			{
				"heading": "How it runs",
				"items": [
					"It runs three times a year: fall, spring and summer.",
					"Fellows meet once a week in a cohort with one or two facilitators and work through the same curriculum.",
					"The curriculum is public at mitaialignment.org/aisf.",
					"Admission is competitive."
				]
			},
			{
				"heading": "After AISF",
				"text": [
					"Everyone who finishes AISF is a fellow and stays one. Fellows can come to fellow events and explainers, and can apply for membership. The Membership chapter in Roles and Responsibilities says how."
				]
			},
			{
				"heading": "Facilitating",
				"text": [
					"Facilitators are organizers for the term they facilitate. Facilitating AISF, in Roles and Responsibilities, covers the role."
				]
			}
		]
	},
	{
		"id": "meetings",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.ch1vaitusp5u",
		"title": "Member meetings",
		"summary": "Member meetings are discussions for members. They run in fixed time blocks each week, and the content in each block rotates.",
		"sections": [
			{
				"heading": "Blocks",
				"text": [
					"Each block keeps its time slot, and the topic changes from week to week. For example:",
					"The Member meetings project page lists the current blocks, their times and the upcoming readings."
				],
				"items": [
					"A technical block: a recent technical paper.",
					"A policy block: a policy paper or proposal.",
					"A lab block: recent posts from AI labs, such as Anthropic's blog."
				]
			},
			{
				"heading": "How a meeting runs",
				"items": [
					"Read the material before you come.",
					"One person leads each meeting and keeps the discussion moving.",
					"Members can lead a meeting or pick its reading. Tell the Member Meetings Lead which block and week you want."
				]
			},
			{
				"heading": "Who can come",
				"text": [
					"Member meetings are for members. AISST members can also come, and MAIA members can go to theirs."
				]
			}
		]
	},
	{
		"id": "programs",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.kyikrack897f",
		"title": "Other programs",
		"summary": "",
		"sections": [
			{
				"heading": "Workshops and upskilling",
				"text": [
					"Technical and policy workshops for members, and longer technical programs such as ARENA in the terms they run."
				]
			},
			{
				"heading": "Research",
				"text": [
					"MAIA helps members find research to work on. We do not run a mentor-pairing program, but senior members can tell you who to contact.",
					"Career advising helps members apply to research programs such as SPAR, MATS and Astra. SPAR matches mentors, usually grad students or professionals, with mentees, usually undergraduates, on alignment research projects."
				],
				"items": [
					"Get the skills first, through AISF, member meetings, workshops and upskilling.",
					"Contact grad students and professors whose work you want to join.",
					"Do research in classes and with other members.",
					"Submit your work to a conference or workshop when you can."
				]
			},
			{
				"heading": "Career advising",
				"text": [
					"One-on-one advising for members thinking about working on AI safety. It covers research fellowship applications and paths beyond technical and policy research, such as grantmaking, communications, strategy research and generalist roles."
				]
			},
			{
				"heading": "Socials and team building",
				"text": [
					"Socials at the MAIA office are open to friends and past fellows unless the event says otherwise. Games nights and other team building events are for members and organizers."
				]
			},
			{
				"heading": "Meetups",
				"text": [
					"One-on-ones, weekly pairs, Big and Little, and group dinners. Set when you are free on the Meetups page in the portal and it schedules from that."
				]
			},
			{
				"heading": "Campus engagement",
				"text": [
					"Tabling, the food truck and other ways MAIA reaches students who have not heard of it."
				]
			},
			{
				"heading": "Programs with AISST and CBAI",
				"text": [
					"MAIA and AISST are separate student groups, both supported by CBAI. Some workshops, talks and socials are open to both groups. Programs run by AISST or CBAI, such as their fellowships and Saturday Research Sprints, belong to them: apply through them and follow their rules."
				]
			}
		]
	},
	{
		"id": "projects",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.3e5sgkxnh5lf",
		"title": "Projects",
		"summary": "A project is a piece of MAIA's work with named people: a program, an event series, a cohort or a piece of operations. Every project has a page in the portal.",
		"sections": [
			{
				"heading": "Joining a project",
				"text": [
					"Find it on the Projects page and ask to join. A lead adds you. Some projects are visible only to organizers or exec."
				]
			},
			{
				"heading": "Proposing a project",
				"text": [
					"Anyone can propose a project from the Projects page. It appears once an exec approves it."
				]
			},
			{
				"heading": "Working on a project",
				"items": [
					"The project's page shows who is on it, leads first, and the hours each person has logged.",
					"Log what you do: a few words, the hours and the date. AISF facilitation is logged automatically.",
					"Mark yourself inactive to stay on a project without getting reminders.",
					"Every project has an Overview page for describing it and linking its documents."
				]
			},
			{
				"heading": "Running a project",
				"items": [
					"Leads change people's roles, the project's symbol, its visibility and who can join, under Settings. They also set its Slack channel there.",
					"One lead is the point of contact. It is the first lead unless a lead names another.",
					"Leads and exec can archive a project. It leaves everyone's sidebar and stays readable under Archived on the Projects page, and a lead or exec can restore it."
				]
			}
		]
	},
	{
		"id": "signup",
		"book": "programs",
		"doc": "1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls",
		"tab": "t.ng4j3fan693",
		"title": "Signing up",
		"summary": "",
		"sections": [
			{
				"heading": "For events",
				"items": [
					"Talks take RSVPs on Luma. Socials use Partiful.",
					"Every event is also on the MAIA calendars on your dashboard. Add to my calendar subscribes your Google Calendar to them.",
					"If you RSVP and then cannot come, change your RSVP so someone else can have the spot."
				]
			},
			{
				"heading": "For AISF",
				"text": [
					"Applications open before each term on the MAIA website."
				]
			},
			{
				"heading": "For membership",
				"text": [
					"Fellows can apply from their Account page in the portal. Membership, in Roles and Responsibilities, says what we look for."
				]
			},
			{
				"heading": "For projects",
				"text": [
					"Ask to join from the Projects page, or propose a new one."
				]
			}
		]
	},
	{
		"id": "membership",
		"book": "roles",
		"doc": "13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo",
		"tab": "t.0",
		"title": "Membership",
		"summary": "MAIA coordinates education and career preparation for MIT students who are seriously considering work on catastrophic risks from AI. We expect members to be building the skills that work needs and to be engaged in learning about the problem.",
		"sections": [
			{
				"heading": "What members get",
				"items": [
					"Use of the MAIA office during MAIA events, or when an organizer has let you in. Office policy, in Logistics and Operations, has the details.",
					"Member meetings.",
					"Invitations to: Upskilling workshops. Internal talks by professors and researchers. Dinners, reading groups, socials and retreats.",
					"Research with other members and mentors, on policy or technical questions.",
					"Projects, the forum and the monthly forecasting questions in the portal.",
					"The member directory, and one-on-ones with members and organizers.",
					"Contact with alignment and governance research organizations, which send people to our workshops, talks and Q&As and recruit from MAIA.",
					"Members can help run member meetings by leading one or choosing its reading."
				]
			},
			{
				"heading": "What we ask of members",
				"items": [
					"Come to some events each term. If you RSVP and cannot come, change your RSVP.",
					"When you are paired for a one-on-one, take it, or say you are skipping this round.",
					"Tell an organizer if something is going wrong, for you or for someone else.",
					"Keep member-only discussion inside MAIA, along with anything someone tells you in confidence."
				],
				"text": [
					"There is no set number of hours."
				]
			},
			{
				"heading": "Fellows and members",
				"text": [
					"Everyone who takes AI Safety Fundamentals is a fellow, and stays one afterwards. Fellows are invited to fellow socials, fellow events and explainers.",
					"At the start of each semester we ask fellows whether they want to stay involved. Those who say yes are active fellows, and those who do not are inactive fellows.",
					"Membership is a separate step with a higher bar. Member meetings are discussions where everyone is expected to have the background and to take part, so they are for members. A fellow who applies and is not accepted stays a fellow, keeps everything fellows get, and can apply again next term."
				]
			},
			{
				"heading": "Why membership is selective",
				"items": [
					"AI safety is a competitive field. A low bar would steer some people toward a career where they may not find work.",
					"Member meetings are only as good as the people in them, so they need members who have the background and take part.",
					"The office is small. Cohorts, member meetings, socials and talks all run there, which limits how many members we can take."
				]
			},
			{
				"heading": "How to become a member",
				"text": [
					"Most people first take AI Safety Fundamentals. After that term, fellows can apply for membership from the Account page in the portal, which also shows where the application stands: submitted, approved, or not approved this round. The exec board reviews applications. If you are not approved, you can apply again next term."
				]
			},
			{
				"heading": "What we look for",
				"items": [
					"Technical or governance skills. Some examples, which are a sample and not a rubric: Technical: a strong grasp of linear algebra and statistics; knowing how transformers work in detail; reading ML papers and reasoning about complex experiments; picking up new math and computer science quickly. Governance: understanding proposals for compute governance or model evaluations; knowing how particular AI-relevant institutions or laws work; holding a productive conversation with a policymaker about a specific proposal.",
					"A good high-level understanding of alignment or AI governance. Can they say what the core difficulties in alignment are, and tell when a proposal does not address them? Do they have considered views on timelines, takeoff speeds and threat models? Members often disagree on these questions. We do not ask for any particular conclusion, only that people think about them carefully.",
					"Active engagement. Are they coming to the programming that would help them, working on a research project, or seriously considering a career in AI safety?",
					"A good effect on discussion. Do they contribute in member meetings, give others useful feedback, and bring knowledge or well-reasoned views that MAIA does not have yet?"
				],
				"text": [
					"Reviewers also read your AISF attendance and what your facilitators wrote about you, or the equivalent from another program."
				]
			},
			{
				"heading": "Current members",
				"text": [
					"The People page in the portal lists everyone's year, course and role, with a short bio where they have written one."
				]
			},
			{
				"heading": "Losing membership",
				"text": [
					"Members are expected to stay active, and the exec board can remove members who do not. They warn the member first and talk it through with them before any decision."
				]
			}
		]
	},
	{
		"id": "leadership",
		"book": "roles",
		"doc": "13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo",
		"tab": "t.369fcv8r1nto",
		"title": "Leadership",
		"summary": "",
		"sections": [
			{
				"heading": "Exec board",
				"text": [
					"The exec board is responsible for MAIA as a whole. Only exec hold \"Director\" titles, so a Director title means a seat on the board. The Fall 2026 board, in draft:"
				],
				"items": [
					"Director: MAIA as a whole: priorities and member admissions",
					"Director of Events and Communications: Social media, publicity, the website, speaker events and MIT finances",
					"Co-Directors of Programs: AISF (curriculum, facilitators, cohorts, admissions) and member meetings",
					"Director of Research Programs: Hermes, compute and hackathons",
					"Director of Community and Operations: Retreats, socials, the forum and career advising",
					"Director of Special Projects: Policy advocacy, bootcamps and one-off projects"
				]
			},
			{
				"heading": "Leads",
				"text": [
					"Leads are organizers responsible for one program, series or job. Draft list:"
				],
				"items": [
					"Socials Lead: Socials, mixers with AISST and CBAI, game nights and retreats",
					"Communications Lead: X, Instagram, LinkedIn, publicity and press",
					"Outreach Lead: Campus engagement, orientation, CPW and work with other student groups",
					"Policy Lead: Policy readings in AISF and about one policy member meeting a month",
					"AI Safety Communication Co-Leads: A public website that explains AI risk to newcomers",
					"Technical Development Lead: Technical upskilling for members, such as ARENA",
					"Faculty Engagement Lead: Faculty contacts and the open letter with AISST",
					"Community Health Lead: Members' wellbeing, and someone to go to with a concern",
					"Career Advising Lead: One-on-one career advising",
					"Member Meetings Lead: Blocks, readings and who leads each meeting",
					"Speaker Events Lead: Inviting speakers, booking rooms and getting people to come",
					"Operations Lead: Food, rooms and office cards",
					"Website Lead: The MAIA website",
					"Merch and Design Lead: Shirts, stickers and posters"
				]
			},
			{
				"heading": "Organizers",
				"text": [
					"Organizers run MAIA's programs. Each organizer is responsible for something specific: a program, an event series, a cohort or a piece of operations. AISF facilitators are organizers for the term they facilitate. Being an organizer covers the role."
				]
			},
			{
				"heading": "CBAI staff",
				"text": [
					"MAIA and AISST share a parent organization, the Cambridge Boston Alignment Initiative (CBAI). Two of its full-time staff spend part of their time on MAIA:"
				],
				"items": [
					"Director of Operations",
					"Operations Associate"
				]
			},
			{
				"heading": "Joining leadership",
				"text": [
					"Tell an exec on Slack. It helps to come with something specific you would like to run. Anyone can also propose a project from the Projects page in the portal, and it appears once an exec approves it."
				]
			}
		]
	},
	{
		"id": "organizer",
		"book": "roles",
		"doc": "13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo",
		"tab": "t.2w4phycysntl",
		"under": "leadership",
		"title": "Being an organizer",
		"summary": "",
		"sections": [
			{
				"heading": "The role",
				"text": [
					"Organizers run MAIA's programs. Each organizer is responsible for something specific: a program, an event series, a cohort or a piece of operations. AISF facilitators are organizers for the term they facilitate. Organizers are also members, so everything in Membership applies to you."
				]
			},
			{
				"heading": "Time commitment",
				"text": [
					"Exec has not set expected hours yet. Until then, agree your hours with your project's lead at the start of term, and log what you actually do."
				]
			},
			{
				"heading": "What comes with it",
				"items": [
					"Card access to the MAIA office",
					"Organizer meetings and organizer pairing rounds",
					"Leading projects and proposing new ones",
					"Attendance registers, event check-in and summary feedback from fellows"
				]
			},
			{
				"heading": "Your project",
				"items": [
					"You are responsible for it from start to finish. If you can no longer do it, tell your lead or an exec early and hand it over.",
					"Log what you do in the project's logbook: a few words and the hours."
				]
			},
			{
				"heading": "Communication",
				"items": [
					"Reply to members and fellows within two days.",
					"Come to organizer meetings. If you miss one, read the notes and reply to anything addressed to you."
				]
			},
			{
				"heading": "Data you can see",
				"text": [
					"Organizers can see attendance, feedback and application data. Use it to run your program, and share it only with the organizers who need it."
				]
			},
			{
				"heading": "The office",
				"text": [
					"You are responsible for anyone you let in until they leave. Leave the office clean, and if you are the last organizer out, turn off the lights and check the door is locked."
				]
			}
		]
	},
	{
		"id": "titles",
		"book": "roles",
		"doc": "13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo",
		"tab": "t.jthxb85k0c8o",
		"under": "leadership",
		"title": "Titles",
		"summary": "",
		"sections": [
			{
				"heading": "Directors",
				"text": [
					"\"Director\" titles are for the exec board only. Each names what that exec member is responsible for, such as Director of Research Programs. The exec board decides its own titles each term."
				]
			},
			{
				"heading": "Leads",
				"text": [
					"A lead is responsible for one program, series or job, such as speaker events or a retreat."
				],
				"items": [
					"The exec member responsible for that area names its leads.",
					"A project's leads in the portal and the people holding its lead title should be the same people.",
					"One person leads at most two things.",
					"A lead directs the people on their own project and nobody else."
				]
			},
			{
				"heading": "Organizer titles",
				"text": [
					"Each person shows one main title, or two at most. Titles show under people's names on the People page."
				],
				"items": [
					"[Project] Lead: The one person responsible for a project",
					"[Project] Co-Lead: Only where the job is too big for one person. Today that is AISF and the portal",
					"[Project] Organizer: Anyone with regular work on a project",
					"AISF Facilitator: Runs a weekly AISF cohort",
					"Hermes Research Manager: Supports Hermes teams through the program",
					"Organizer: Has not settled on a project yet"
				]
			},
			{
				"heading": "What a lead does",
				"items": [
					"At the start of term, writes a short plan on the project's Overview page: what will run, when, and who does what.",
					"Keeps the logbook up to date.",
					"Replies to people on their project within two days.",
					"At the end of term, writes a handover: what happened, what to change and who is taking over. If nobody is taking over, tells exec before the term ends."
				]
			},
			{
				"heading": "How titles are set and end",
				"items": [
					"Only exec can give or remove a title, from the People page with the Edit roles button.",
					"A title ends with the term. Past titles stay on the person's record with the term they held them.",
					"A few titles come with access the job needs. For example, AISF leads can see AISF applications."
				]
			},
			{
				"heading": "Stepping down",
				"text": [
					"Tell your exec contact as early as you can and hand over your work. The exec board can also end a title if the work is not getting done. They talk to the person first."
				]
			}
		]
	},
	{
		"id": "facilitator",
		"book": "roles",
		"doc": "13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo",
		"tab": "t.12y30546qme8",
		"title": "Facilitating AISF",
		"summary": "",
		"sections": [
			{
				"heading": "Becoming a facilitator",
				"text": [
					"The AISF leads invite people they think would facilitate well, sometimes with an interview. If you are interested, message the AISF leads."
				]
			},
			{
				"heading": "Time commitment",
				"text": [
					"About three hours a week. The portal counts three hours for every session you run, which covers the session and preparation. One-on-ones with your fellows are on top of that."
				]
			},
			{
				"heading": "Each week",
				"items": [
					"Do the readings before the session.",
					"Take attendance at the start. Mark each fellow Present or Excused, and leave a fellow unmarked if they did not come and did not tell you.",
					"Star any fellow who stood out that week and write a few words about why. Reviewers read these notes when the fellow applies for membership."
				]
			},
			{
				"heading": "One-on-ones",
				"text": [
					"Meet each of your fellows one-on-one during the term. The facilitator pairing rounds set these up."
				]
			},
			{
				"heading": "If you cannot make a session",
				"text": [
					"Say so on the session page so another facilitator can cover it, and tell your fellows before the session."
				]
			},
			{
				"heading": "Make-ups",
				"text": [
					"A fellow who misses their own session can go to another cohort's that week. They choose it themselves and do not need approval. Mark a visiting fellow as Make-up."
				]
			},
			{
				"heading": "The weekly form",
				"text": [
					"Fellows' ratings and comments go to their own cohort's facilitators and to the AISF leads."
				]
			}
		]
	},
	{
		"id": "mission",
		"book": "community",
		"doc": "1Cy8_mGMlDdtZOg0uYvTQhneywArtZLXCxqFc2__OOpE",
		"tab": "t.0",
		"title": "About MAIA",
		"summary": "MIT AI Alignment (MAIA) works to reduce catastrophic risks from advanced AI. We support students through education, research and career development.",
		"sections": [
			{
				"heading": "Who is part of MAIA",
				"text": [
					"MIT undergraduate and graduate students, along with researchers and students from across Boston."
				]
			},
			{
				"heading": "What we do",
				"items": [
					"Education: the AI Safety Fundamentals fellowship, member meetings, explainers, talks and workshops.",
					"Research: help finding research and people to do it with, on technical or governance problems.",
					"Careers: advising for students thinking about working on AI safety."
				],
				"text": [
					"Programs and Events describes each of these."
				]
			},
			{
				"heading": "Funding",
				"text": [
					"MAIA is supported by the Cambridge Boston Alignment Initiative (CBAI), with funding from Coefficient Giving (formerly Open Philanthropy), a foundation that works on reducing risks from advanced AI. That funding pays for the office."
				]
			},
			{
				"heading": "CBAI",
				"text": [
					"CBAI is a nonprofit that supports research and programs on reducing risks from advanced AI. It is the parent organization of both MAIA and AISST, and employs the staff listed under Leadership in Roles and Responsibilities."
				]
			},
			{
				"heading": "AISST",
				"text": [
					"AISST, the AI Safety Student Team at Harvard, is our sister group under CBAI, and our leadership works closely with theirs. Some workshops, talks and socials are open to both groups, and AISST members can come to MAIA member meetings and MAIA members to theirs."
				]
			},
			{
				"heading": "MIT recognition",
				"text": [
					"Not written yet."
				]
			}
		]
	},
	{
		"id": "community",
		"book": "community",
		"doc": "1Cy8_mGMlDdtZOg0uYvTQhneywArtZLXCxqFc2__OOpE",
		"tab": "t.xq1rlictgwtv",
		"title": "Community health",
		"summary": "We want MAIA to be a welcoming community for all of its members.",
		"sections": [
			{
				"heading": "What we ask of everyone",
				"items": [
					"Treat each other with respect, in the office, on Slack and in the forum.",
					"Share what you know, and do not make people feel unwelcome for not knowing a topic yet.",
					"When you disagree, say what is wrong with the argument and leave the person out of it.",
					"Keep serious conversations from becoming overwhelming for the people in them."
				]
			},
			{
				"heading": "Talking about heavy topics",
				"text": [
					"A lot of what we discuss is frightening if you take it seriously, and people are at different points with it. Pay attention to who is in the room. If someone looks overwhelmed, slow down or change the subject."
				]
			},
			{
				"heading": "If something goes wrong",
				"text": [
					"If an interaction at MAIA leaves you uncomfortable or overwhelmed, talk to an exec member you trust or to the Community Health Lead. That includes imposter syndrome, an interaction that felt off, or anything else, large or small. You do not need to decide first whether it is serious enough."
				]
			}
		]
	}
];
