// For a pop-up that has to be dealt with before anything else (`use:overPage` on its dialog, or on the sheet
// that holds it). It is moved to the portal's root, because a card's backdrop filter would keep a fixed element
// inside that card, with the page around it still open to clicks. While it is up, everything already there can't
// be clicked, reached with Tab or scrolled; a menu it opens is added later, so that still works.
let locks = 0;

export function overPage(node: HTMLElement) {
	const root = node.closest('.portal') ?? document.body;
	const from = document.activeElement as HTMLElement | null;
	if (node.parentElement !== root) root.appendChild(node);
	// Its own veil is left alone, so that a click on it can still close the pop-up.
	const held = [...root.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child !== node && !child.inert && !child.classList.contains('veil'));
	for (const child of held) child.inert = true;
	if (!locks++) document.documentElement.style.overflow = 'hidden';
	return {
		destroy() {
			for (const child of held) child.inert = false;
			if (!--locks) document.documentElement.style.overflow = '';
			node.remove();
			if (from?.isConnected && (!document.activeElement || document.activeElement === document.body)) from.focus();
		}
	};
}
