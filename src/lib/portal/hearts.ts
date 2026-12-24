// The heart button under what Atlas posts in Slack: a thank-you in the DM to whoever was thanked, feedback or a comment in
// the team's channel, project updates in the same, and briefs and sessions in #organizers-updates. A heart reaction on one of these messages counts too. It is the same heart as the portal's (`heart` in actions.ts, `hearts` in the database), and the button
// says how many there are. Finding and editing the message is in server/portal/hearts.ts.
import type { Database } from './model.ts';

/** What can be hearted from Slack too: `thanks:<id>`, `feedback:<id>`, `event:<id>`, `news:<project>/<id>` (a project update) or `update:<project>/<due>` (a brief, which
 * keeps its own hearts, so this last one is only a name for it here). */
export const inSlack = (on: unknown): on is string => typeof on === 'string' && /^(thanks|feedback|event|news|update):./.test(on);
const personal = (on: string) => /^(thanks|feedback):/.test(on);
/** A brief by the name its button carries, and back. */
export const updateKey = (project: string, due: string) => `update:${project}/${due}`;
export const updateOf = (on: string) => {
	const [, project, due] = on.match(/^update:(.+)\/(\d{4}-\d\d-\d\d)$/) ?? [];
	return project ? { project, due } : undefined;
};

/** Whether a Slack reaction is a heart, in any colour. A broken heart is not. */
export const heartEmoji = (name: string) => name !== 'broken_heart' && /^(heart|hearts|[a-z_]+_heart|heartbeat|heartpulse|two_hearts|revolving_hearts|heart_on_fire|heavy_heart_exclamation_mark_ornament|cupid)$/.test(name);

/** The hearts one person is sent: those on a thank-you or on feedback, only with the thank-you or feedback itself. */
export function heartsFor(hearts: Database['hearts'], thanks: Database['thanks'], feedback: Database['feedback']): Database['hearts'] {
	if (!hearts) return hearts;
	const seen = new Set([...thanks.map(item => `thanks:${item.id}`), ...feedback.map(item => `feedback:${item.id}`)]);
	return Object.fromEntries(Object.entries(hearts).filter(([on]) => !personal(on) || seen.has(on)));
}

// A thank-you has one person to heart it, so its button says whether they have.
const label = (on: string, count: number) => (!count ? '💜 Heart' : on.startsWith('thanks:') ? '💜 Hearted' : `💜 ${count}`);
export const heartButton = (on: string, count = 0, id = '0') => ({
	type: 'button', text: { type: 'plain_text', text: label(on, count), emoji: true }, action_id: `heart:${id}`, value: on
});

/** The heart on an example of the message, sent to show what one looks like. No thank-you is behind it, so a press only turns the button over. */
export const EXAMPLE_HEART = 'thanks:example';

type Element = { action_id?: string; value?: string };
type Block = { type: string } & Record<string, unknown>;
const isHeart = (element: Element, on: string) => !!element.action_id?.startsWith('heart:') && element.value === on;
/** Whether a message has the heart button for this. */
export const hasHeart = (blocks: Block[] | undefined, on: string) => !!blocks?.some(block => (block.elements as Element[] | undefined)?.some(element => isHeart(element, on)));
/** What a message's one heart button is for. Nothing for a message with none, or with several, where a reaction could mean any of them. */
export function heartedBy(blocks: Block[] | undefined): string | undefined {
	const found = (blocks ?? []).flatMap(block => (block.elements as Element[] | undefined) ?? []).filter(element => element.action_id?.startsWith('heart:') && inSlack(element.value));
	return found.length === 1 ? found[0].value : undefined;
}
/** The message's blocks with that button saying how many hearts there are now. */
export const withHearts = <B extends Block>(blocks: B[], on: string, count: number): B[] => blocks.map(block => {
	const elements = block.elements as Element[] | undefined;
	if (!elements?.some(element => isHeart(element, on))) return block;
	return { ...block, elements: elements.map(element => (isHeart(element, on) ? heartButton(on, count, element.action_id!.slice('heart:'.length)) : element)) };
});
/** The example's blocks with its heart the other way. */
export const turnedOver = <B extends Block>(blocks: B[]): B[] => {
	const on = blocks.flatMap(block => (block.elements as (Element & { text?: { text: string } })[] | undefined) ?? []).find(element => isHeart(element, EXAMPLE_HEART));
	return withHearts(blocks, EXAMPLE_HEART, on?.text?.text.endsWith('Hearted') ? 0 : 1);
};
