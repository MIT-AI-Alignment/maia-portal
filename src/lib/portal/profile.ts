// Whose profile card is open, and where on the page it was asked for.
import { writable } from 'svelte/store';
import type { PastLine } from './applicantPast';

/** An applicant whose name was clicked on Applications: the panel shows their history with MAIA. `past` is what the
 * application already carries, shown until the latest is read. */
export type Applicant = { application: string; personId?: string; name: string; email: string; about: string; past: PastLine[] };
export const profile = writable<{ id: string; x: number; y: number; applicant?: Applicant } | null>(null);
