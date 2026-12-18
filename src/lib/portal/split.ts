// The résumé beside an application, as a true split screen: on a wide screen the viewer is moved to the
// portal's top level and fixed to the right half of the window, and the page keeps to the left half
// (`html.resume-split` in portal.css). On a narrow screen it stays where it is, under the answers.
export const WIDE = '(min-width: 901px)';

export function splitScreen(node: HTMLElement) {
	if (!matchMedia(WIDE).matches) return {};
	(node.closest('.portal') ?? document.body).appendChild(node);
	node.classList.add('split-screen');
	document.documentElement.classList.add('resume-split');
	return {
		destroy() {
			node.remove();
			document.documentElement.classList.remove('resume-split');
		}
	};
}
