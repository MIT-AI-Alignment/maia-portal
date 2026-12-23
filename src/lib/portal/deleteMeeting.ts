import { confirm } from './confirm';
import type { PortalEvent } from './model';
import { removeEvent } from './store';

/** Asks, then deletes a member meeting. True once it is deleted. */
export async function deleteMeeting(event: PortalEvent): Promise<boolean> {
	const count = (event.signups ?? []).length;
	const sure = await confirm({
		title: `Delete “${event.title}”?`,
		text: `It comes off everyone’s schedule${count ? `, and the ${count} ${count === 1 ? 'person' : 'people'} registered are removed` : ''}${event.lumaId ? ', and its Luma event is cancelled, which Luma emails to everyone signed up' : ''}. This cannot be undone.`,
		yes: 'Delete meeting', danger: true
	});
	if (sure) removeEvent(event.id);
	return sure;
}
