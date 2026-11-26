// Asking "are you sure?" before something that affects other people or cannot be put
// back with one click. `confirm` opens the dialog (ConfirmModal, in the portal layout)
// and resolves to what the person chose.
import { writable } from 'svelte/store';

export type Question = { title: string; text: string; yes: string; danger?: boolean };
export const asking = writable<(Question & { answer: (ok: boolean) => void }) | null>(null);

export const confirm = (question: Question) =>
	new Promise<boolean>(resolve => asking.set({ ...question, answer: ok => { asking.set(null); resolve(ok); } }));
