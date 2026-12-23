// Project updates: what people on a project write about it on any day, next to the Biweekly Brief it owes twice a month (pulse.ts).
// On a project with areas (`areasOf` in projects.ts) each one is about one of them. Atlas posts it in that area's Slack
// channel (updatesChannel.ts) and copies it into the project's Google Doc (projectDocs.ts). Organizers and exec read them.
import type { Person, Project, ProjectUpdate } from './model.ts';
import { canSeeProject, isTeam, leadsProject, onProject } from './projects.ts';

/** The name a heart on one is kept under, and what its Slack message carries. */
export const newsKey = (project: Pick<Project, 'id'>, item: Pick<ProjectUpdate, 'id'>) => `news:${project.id}/${item.id}`;

/** The people on a live project and exec write them. Programs people take part in have none. */
export const postsUpdates = (project: Project, person: Person) => project.status === 'active' && isTeam(project) && canSeeProject(project, person) && (leadsProject(project, person) || onProject(project, person.id));
/** Whoever wrote it, the project's leads and exec change or delete one. */
export const editsUpdate = (project: Project, person: Person, item: ProjectUpdate) => item.by === person.id || leadsProject(project, person);

export type NewsItem = { project: Project; item: ProjectUpdate };
/** Every update this person can read, newest first. */
export const newsFeed = (projects: Project[], person: Person): NewsItem[] =>
	projects.filter(p => (p.status === 'active' || p.status === 'closed') && canSeeProject(p, person)).flatMap(project => (project.updates ?? []).map(item => ({ project, item })))
		.sort((a, b) => b.item.at.localeCompare(a.item.at));
