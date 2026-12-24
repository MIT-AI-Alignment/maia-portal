// Fields that have to be filled in, on every form in the portal. portal.css puts a red star after the label of
// any `.p-field` holding a `required` control. A control of the portal's own (Select, DateField, CodeBoxes) has
// no `required`, so its field says so itself: data-must="empty" until it has an answer, then data-must="done".
// Sending with something left out turns those fields red, all at once, in place of the browser's bubble on the
// first one. Used as an action on the portal's root element. The forms in portalForms.ts check their own answers
// (`novalidate`) and share only the look.
type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const empty = (control: Control) => control.validity.valueMissing || (['text', 'textarea', 'search'].includes(control.type) && !control.value.trim());
const waits = (element: Element) => (element instanceof HTMLElement && element.dataset.must ? element.dataset.must === 'empty' : empty(element as Control));
/** What is still to be filled in, in the order it is on the page. */
const missing = (form: HTMLFormElement) => [...form.querySelectorAll<HTMLElement>(':is(input, textarea, select):required:enabled, [data-must="empty"]')].filter(waits);
const fieldOf = (element: HTMLElement) => element.closest<HTMLElement>('.p-field, .tick') ?? element;
const nameOf = (element: HTMLElement) => {
	const field = fieldOf(element);
	return (field === element && !element.dataset.must ? element.getAttribute('aria-label') : field.firstElementChild?.textContent?.trim() || field.textContent?.trim()) || element.getAttribute('aria-label') || '';
};

export function required(root: HTMLElement) {
	// The red says nothing to a screen reader, so the names of the fields are read out.
	const said = document.createElement('div');
	said.className = 'sr-only';
	said.setAttribute('role', 'alert');
	root.appendChild(said);
	let marked: HTMLElement[] = [];
	let shown: HTMLFormElement | null = null;

	function show(form: HTMLFormElement) {
		if (shown === form) return;
		// The browser reports every empty control one after another; once is enough.
		shown = form;
		setTimeout(() => (shown = null));
		const left = missing(form);
		// A page can hold more than one form, so what is still red in another stays known.
		marked = [...new Set([...marked, ...left])];
		for (const element of left) {
			if (!element.dataset.must) element.setAttribute('aria-invalid', 'true');
			fieldOf(element).dataset.missed = '';
		}
		said.textContent = `Required: ${[...new Set(left.map(nameOf))].join(', ')}`;
		const first = left[0];
		first.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		(first.dataset.must ? first.querySelector<HTMLElement>('input, textarea, button') : first)?.focus({ preventScroll: true });
	}
	function invalid(event: Event) {
		const form = (event.target as Control).form;
		if (!form || form.noValidate || !missing(form).length) return;
		event.preventDefault();
		show(form);
	}
	// The browser lets through spaces, and knows nothing of the portal's own controls.
	function submit(event: Event) {
		const form = event.target as HTMLFormElement;
		if (form.noValidate || !missing(form).length) return;
		event.preventDefault();
		event.stopPropagation();
		show(form);
	}
	/** Takes the red off whatever has an answer by now. */
	function settle() {
		if (!marked.length) return;
		setTimeout(() => {
			const left = marked.filter(element => element.isConnected && waits(element));
			for (const element of marked) {
				if (left.includes(element)) continue;
				if (!element.dataset.must) element.removeAttribute('aria-invalid');
				if (!left.some(other => fieldOf(other) === fieldOf(element))) delete fieldOf(element).dataset.missed;
			}
			marked = left;
			if (!left.length) said.textContent = '';
		});
	}
	const settles = ['input', 'change', 'click', 'keyup'];
	root.addEventListener('invalid', invalid, true);
	root.addEventListener('submit', submit, true);
	for (const kind of settles) root.addEventListener(kind, settle, true);
	return {
		destroy() {
			root.removeEventListener('invalid', invalid, true);
			root.removeEventListener('submit', submit, true);
			for (const kind of settles) root.removeEventListener(kind, settle, true);
			said.remove();
		}
	};
}
