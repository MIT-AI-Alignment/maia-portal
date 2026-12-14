// Hover explanations. Anything in the portal with a `title` gets it shown in the portal's
// own small panel instead of the browser's: after a short pause, beside the control,
// and again when the control is reached with the keyboard. Used as an action on the
// portal's root element.
export function tips(root: HTMLElement) {
	const tip = document.createElement('div');
	tip.className = 'p-tip';
	tip.setAttribute('role', 'tooltip');
	root.appendChild(tip);
	let target: HTMLElement | null = null;
	let timer: ReturnType<typeof setTimeout>;

	function show(element: HTMLElement) {
		const text = element.dataset.tip;
		if (!text) return;
		// Sidebar entries get a heading and the panel style of the rest of the portal.
		const label = element.dataset.tipLabel;
		tip.className = label ? 'p-tip side p-pop' : 'p-tip';
		tip.replaceChildren();
		if (label) {
			const head = document.createElement('strong');
			head.textContent = label;
			const body = document.createElement('span');
			body.textContent = text;
			tip.append(head, body);
		} else tip.textContent = text;
		tip.classList.add('on');
		const box = element.getBoundingClientRect();
		const own = tip.getBoundingClientRect();
		// data-tip-side="right" (the sidebar) puts it beside the control instead of above it.
		const right = element.dataset.tipSide === 'right' && box.right + own.width + 18 < window.innerWidth;
		const above = box.top - own.height - 8;
		const top = right
			? Math.max(8, Math.min(window.innerHeight - own.height - 8, box.top + box.height / 2 - own.height / 2))
			: above >= 8 ? above : box.bottom + 8;
		const left = right ? box.right + 10 : Math.max(8, Math.min(window.innerWidth - own.width - 8, box.left + box.width / 2 - own.width / 2));
		tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
	}
	function hide() {
		clearTimeout(timer);
		target = null;
		tip.classList.remove('on');
	}
	function enter(event: Event, delay: number) {
		const element = (event.target as HTMLElement).closest?.<HTMLElement>('[title], [data-tip]');
		if (!element || element === target || !root.contains(element)) return;
		// Take the text off `title` so the browser does not show its own on top.
		const title = element.getAttribute('title');
		if (title) {
			element.dataset.tip = title;
			element.removeAttribute('title');
			if (!element.getAttribute('aria-label') && !element.textContent?.trim()) element.setAttribute('aria-label', title);
		}
		hide();
		target = element;
		timer = setTimeout(() => target === element && show(element), delay);
	}
	// A finger has no hover: the mouse events a phone makes up after a tap would leave a panel sitting over the
	// control just pressed. Keyboard focus still shows them.
	let touched = 0;
	const touch = (event: PointerEvent) => {
		if (event.pointerType !== 'touch') return;
		touched = Date.now();
		hide();
	};
	const over = (event: Event) => Date.now() - touched > 1000 && enter(event, 350);
	const focus = (event: Event) => (event.target as HTMLElement).matches?.(':focus-visible') && enter(event, 0);
	const out = (event: MouseEvent) => {
		if (target && !target.contains(event.relatedTarget as Node)) hide();
	};

	root.addEventListener('mouseover', over);
	root.addEventListener('mouseout', out);
	root.addEventListener('focusin', focus);
	root.addEventListener('focusout', hide);
	root.addEventListener('mousedown', hide);
	root.addEventListener('pointerdown', touch);
	window.addEventListener('scroll', hide, true);
	return {
		destroy() {
			hide();
			root.removeEventListener('mouseover', over);
			root.removeEventListener('mouseout', out);
			root.removeEventListener('focusin', focus);
			root.removeEventListener('focusout', hide);
			root.removeEventListener('mousedown', hide);
			root.removeEventListener('pointerdown', touch);
			window.removeEventListener('scroll', hide, true);
			tip.remove();
		}
	};
}
