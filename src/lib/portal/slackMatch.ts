// Which Slack account belongs to someone on the roster. The roster holds MIT addresses and many people joined
// Slack with another one, so the address alone misses them. A match by name is only good for a profile photo
// (server/portal/photos.ts): sign-in codes and messages go by address (server/portal/slackPeople.ts). A match is
// only made when it can be one person: the same address, or the same full name held by exactly one person on the
// roster and exactly one account in Slack. Anything less certain is left for a person to settle.

export type SlackMember = { id: string; email?: string; names: string[] };

/** A name as compared: lower case, accents and punctuation dropped, a bracketed nickname left out. */
export const sameName = (name: string) =>
	name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** The Slack account for one person, with how it was found, or nothing when no account is certainly theirs. */
export function slackMatch(
	person: { id: string; name: string; email: string },
	roster: { id: string; name: string; email: string }[],
	members: SlackMember[]
): { id: string; how: 'email' | 'name' } | undefined {
	const address = person.email.toLowerCase();
	const byEmail = members.filter(member => member.email?.toLowerCase() === address);
	if (byEmail.length === 1) return { id: byEmail[0].id, how: 'email' };
	if (byEmail.length) return undefined;
	const name = sameName(person.name);
	// One word is not a full name, and a name two people on the roster share cannot say which of them it is.
	if (!name.includes(' ') || roster.filter(other => sameName(other.name) === name).length !== 1) return undefined;
	const byName = members.filter(member => member.names.some(held => sameName(held) === name));
	if (byName.length !== 1) return undefined;
	// The account already belongs to someone else on the roster by its address.
	const theirs = byName[0].email?.toLowerCase();
	if (theirs && roster.some(other => other.id !== person.id && other.email.toLowerCase() === theirs)) return undefined;
	return { id: byName[0].id, how: 'name' };
}
