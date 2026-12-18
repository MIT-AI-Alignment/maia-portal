// The spring check-in, while it is still a draft: who it would go to, and made-up answers from the example
// members so exec can see how the answers read. No real answers exist until the form is opened to members.
import { can, standing, type Person } from './model.ts';
import type { Answers } from './portalForms.ts';

export type CheckIn = { personId: string; at: string; answers: Answers };

/** Everyone it asks: active members, organizers and exec. Fellows are not members yet. */
export const askedOf = (people: Person[]) =>
	people.filter(p => can(p.role, 'directory') && p.role !== 'fellow' && standing(p) === 'active' && !p.alum);

export const EXAMPLE_CHECK_INS: CheckIn[] = [
	{ personId: 'praman', at: '2027-01-21T15:12:00.000Z', answers: { staying: 'Yes', campus: 'Yes', section: 'In the office', facilitate: 'Yes', projects: 'Speaker events\nAISF curriculum', now: 'Reading on scalable oversight and starting a UROP on reward hacking in coding agents.', help: 'A reading group on interpretability papers.' } },
	{ personId: 'jabiola', at: '2027-01-22T01:40:00.000Z', answers: { staying: 'Yes', campus: 'Yes', section: 'On campus', facilitate: 'Maybe', projects: 'Socials', now: 'Taking 6.S898 and helping a lab with evals for biology questions.' } },
	{ personId: 'wzhao', at: '2027-01-23T18:05:00.000Z', answers: { staying: 'Taking the semester off', why: 'Finishing my MEng thesis. Back in the fall.' } },
	{ personId: 'nhaddad', at: '2027-01-24T20:30:00.000Z', answers: { staying: 'Yes', campus: 'No', section: 'Either', facilitate: 'No', projects: 'Outreach and recruiting', now: 'Policy internship in DC through May, working on compute governance.', help: 'Calls I can join from DC.' } },
	{ personId: 'tlindq', at: '2027-01-20T14:00:00.000Z', answers: { staying: 'Yes', campus: 'Yes', section: 'In the office', facilitate: 'Yes', projects: 'AISF curriculum\nResearch projects', now: 'Writing the spring AISF readings and a small project on probing for deception.' } },
	{ personId: 'hsato', at: '2027-01-25T16:45:00.000Z', answers: { staying: 'Leaving MAIA', why: 'Graduating early and moving to the Bay Area.' } }
];
