// Who the hosted portal is open to while it is being tried out. Both are comma-separated lists of people's ids.
// PORTAL_ONLY: with it set, only these people are sent anything (Atlas's reminders, sign-in codes by Slack or
// email), can sign in, or can press a button in Slack. Empty opens the portal to everyone on the roster.
// PORTAL_SIGNIN: people PORTAL_ONLY holds back who may still sign in. They are sent their sign-in code and the
// reminders marked `open` (atlas.ts): a facilitator's fellows who applied for membership and wait on their feedback,
// and adding photos of an event they ran.
import { env } from '$env/dynamic/private';

/** The one switch for what Atlas sends by itself: reminders and news, to a person or to a project's channel, by Slack, email or phone. While
 * this is false nobody is sent any, whoever they are, and what comes due is recorded as held, so none of it goes out once this is
 * true again. Sign-in codes, a reminder someone asked Atlas for, and posts of what someone wrote are not reminders. */
export const REMINDERS: boolean = false;

const list = (value: string | undefined) => (value || '').split(',').map(id => id.trim()).filter(Boolean);

/** May be sent reminders and act from Slack. */
export const reached = (id: string) => !list(env.PORTAL_ONLY).length || list(env.PORTAL_ONLY).includes(id);

/** May be sent a sign-in code, by Slack or email, and sign in with Google. */
export const maySignIn = (id: string) => reached(id) || list(env.PORTAL_SIGNIN).includes(id);

/** May Atlas post in a project's channel, where everyone in it reads it: only once PORTAL_ONLY is lifted. */
export const postsInChannels = () => !list(env.PORTAL_ONLY).length;

/** May an address with no account be emailed how to ask for one (auth/link): only once PORTAL_ONLY is lifted. */
export const emailsStrangers = () => !list(env.PORTAL_ONLY).length;
