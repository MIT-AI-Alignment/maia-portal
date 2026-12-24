// The profile fields asked for both on the setup page and on the Account page.

/** Typed digits fall into (617) 555-0100 as you go. A number starting with + is left as typed. */
export function phoneFormat(value: string): string {
	if (value.trim().startsWith('+')) return value.replace(/[^0-9+ ]/g, '').slice(0, 20);
	const digits = value.replace(/\D/g, '').slice(0, 10);
	if (digits.length < 4) return digits;
	if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
	return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}
/** A whole number, as `phoneFormat` writes it: for an input's `pattern`. */
export const PHONE = '(\\(\\d{3}\\) \\d{3}-\\d{4}|\\+[0-9 ]{8,19})';

/** Said under the phone number wherever it is asked for, which is labelled optional but recommended: who sees it and what for. */
export const WHY_PHONE = 'Only MAIA’s organizers can see it, and they’ll only use it to reach you quickly.';

/** What a bio is asked for with (David's words): above the box in setup, and in gray in an empty one on the Account page. */
export const BIO = 'What are you currently working on? What are your interests in AI safety? Tell us a bit more about yourself.';
const STARTS = ["I'm working on", 'I want to learn more about', 'Ask me about', 'Outside of MAIA, I'];
/** A bio without the template lines older ones may still hold: one left as it is says nothing. */
export const written = (bio: string) => bio.split('\n').filter(line => !line.trim() || !STARTS.includes(line.trim())).join('\n').trim();
