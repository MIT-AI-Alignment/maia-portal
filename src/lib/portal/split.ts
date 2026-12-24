// The résumé beside an application, as a true split screen: on a wide screen the viewer is moved to the
// portal's top level and fixed to the right half of the window, and the page keeps to the left half
// (`html.resume-split` in portal.css). On a narrow screen it stays where it is, under the answers, and it
// moves between the two when the window is resized.
export const WIDE = '(min-width: 901px)';

/** The viewers now split. Opening the next application can add its viewer before the last one's is taken away, so the page goes back to full width only when none is left. */
const showing = new Set<HTMLElement>();
const mark = () => document.documentElement.classList.toggle('resume-split', showing.size > 0);

export function splitScreen(node: HTMLElement) {
	const wide = matchMedia(WIDE);
	// Holds the viewer's place under the answers while it is away.
	const place = document.createComment('résumé');
	node.before(place);
	const lay = () => {
		if (wide.matches === showing.has(node)) return;
		if (wide.matches) {
			(node.closest('.portal') ?? document.body).appendChild(node);
			showing.add(node);
		} else {
			place.after(node);
			showing.delete(node);
		}
		node.classList.toggle('split-screen', wide.matches);
		mark();
	};
	lay();
	wide.addEventListener('change', lay);
	return {
		destroy() {
			wide.removeEventListener('change', lay);
			place.remove();
			node.remove();
			showing.delete(node);
			mark();
		}
	};
}

/** A file's address for the viewer: a PDF opens at the full width of its half, without the page thumbnails that would take a third of it. */
export const inViewer = (src: string, name: string) => (/\.pdf$/i.test(name) || !/\.\w{2,5}$/.test(name) ? `${src}#navpanes=0&pagemode=none&view=FitH` : src);
