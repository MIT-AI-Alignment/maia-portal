// The add-or-change-an-event dialog (EventModal, in the portal layout). Set to an event
// to change it, or to 'new' to add one.
import { writable } from 'svelte/store';
import type { PortalEvent } from './model';

export const editing = writable<PortalEvent | 'new' | null>(null);
