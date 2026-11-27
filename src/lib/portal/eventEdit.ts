// The add-or-change-an-event dialog (EventModal, in the portal layout). Set to an event
// to change it, 'new' to add one, or 'new-meeting' for the shorter member meeting form.
import { writable } from 'svelte/store';
import type { PortalEvent } from './model';

export const editing = writable<PortalEvent | 'new' | 'new-meeting' | null>(null);
