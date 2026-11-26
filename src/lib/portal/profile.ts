// Whose profile card is open, and where on the page it was asked for.
import { writable } from 'svelte/store';

export const profile = writable<{ id: string; x: number; y: number } | null>(null);
