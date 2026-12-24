// Who the hosted portal is open to, and who Atlas and the portal's email may write to. Signing in and being written to are
// separate: everyone in Community may sign in, and being let in brings nothing but the code they asked for (David, 23 Dec 2026).
// Both are comma-separated lists of people's ids.
// PORTAL_ONLY: with it set, only these people are sent anything besides a sign-in code (Atlas's reminders, calendar
// invitations, email) or can press a button in Slack. Empty sends to everyone on the roster.
// PORTAL_SIGNIN: people PORTAL_ONLY holds back who are still sent the reminders marked `open` (atlas.ts): a facilitator's
// fellows who applied for membership and wait on their feedback, and adding photos of an event they ran. They may also
// sign in when they are not on the Community page.
import { env } from '$env/dynamic/private';

/** The one switch for what Atlas sends by itself: reminders and news, to a person or to a project's channel, by Slack, email or phone. While
 * this is false nobody is sent any, whoever they are, and what comes due is recorded as held, so none of it goes out once this is
 * true again. Sign-in codes, a thank-you to the person thanked, a reminder someone asked Atlas for, and posts of what someone wrote are not reminders. */
export const REMINDERS: boolean = false;

const list = (value: string | undefined) => (value || '').split(',').map(id => id.trim()).filter(Boolean);

/** May be sent reminders and act from Slack. */
export const reached = (id: string) => !list(env.PORTAL_ONLY).length || list(env.PORTAL_ONLY).includes(id);

/** May be sent the few reminders marked `open`, and be put in a conversation with exec (organizing.ts). Never says who may sign in. */
export const reachedEarly = (id: string) => reached(id) || list(env.PORTAL_SIGNIN).includes(id);

/** May sign in, and be sent the code for it by Slack or email: everyone on the Community page. Says nothing about any other message. */
export const maySignIn = (person: { id: string; unlisted?: boolean | null }) => !person.unlisted || reachedEarly(person.id);

/** May Atlas post in a project's channel, where everyone in it reads it: only once PORTAL_ONLY is lifted. */
export const postsInChannels = () => !list(env.PORTAL_ONLY).length;

/** May an address with no account be emailed how to ask for one (auth/link): only once PORTAL_ONLY is lifted. */
export const emailsStrangers = () => !list(env.PORTAL_ONLY).length;
