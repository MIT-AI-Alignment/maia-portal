// Localhost only: pretending a project update is due, to try the reminder out between semesters (UpdateTrial.svelte).
import { browser } from '$app/environment';
import { writable } from 'svelte/store';

export const trying = browser && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
/** Days from today an update is pretended to be due; null for the real date. */
export const pretend = writable<number | null>(trying ? -2 : null);
