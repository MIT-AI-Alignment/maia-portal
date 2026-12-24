// The add-or-change-an-event dialog (EventModal, in the portal layout). Set to an event
// to change it, 'new' to add one, 'new-meeting' for the shorter member meeting form, or { session }
// to add a session for that project with calendar invitations to everyone on it. { title, day, audience } adds one with those filled in.
import { writable } from 'svelte/store';
import type { Audience, PortalEvent } from './model';

export const editing = writable<PortalEvent | 'new' | 'new-meeting' | { session: string } | { title: string; day: string; audience?: Audience } | null>(null);
