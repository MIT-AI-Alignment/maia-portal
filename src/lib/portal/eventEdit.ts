// The add-or-change-an-event dialog (EventModal, in the portal layout). Set to an event
// to change it, 'new' to add one, 'new-meeting' for the shorter member meeting form, or { session }
// to add a session for that project with calendar invitations to everyone on it.
import { writable } from 'svelte/store';
import type { PortalEvent } from './model';

export const editing = writable<PortalEvent | 'new' | 'new-meeting' | { session: string } | null>(null);
