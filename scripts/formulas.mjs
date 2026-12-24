// Typesets the formulas in the forecasts' scoring details, so that the page carries no math library, only KaTeX's stylesheet.
//   node scripts/formulas.mjs > src/lib/portal/formulas.ts
import katex from 'katex';

const FORMULAS = {
	chance: ['S = 10\\left[1 - 4(1-q)^2\\right].', true],
	curve: ['\\begin{gathered} f(x) \\propto e^{-(x-m)^2 / 2\\sigma^2}, \\\\[6pt] \\sigma = \\begin{cases} k\\,(m-a) & x < m, \\\\ k\\,(b-m) & x \\ge m. \\end{cases} \\end{gathered}', true],
	number: ['S = 10\\log_{10} f(x).', true],
	S: ['S'], q: ['q'], f: ['f'], x: ['x'], m: ['m'], a: ['a'], b: ['b'], k: ['k'], interval: ['[a, b]'], level: ['f = 1'],
	most: ['10'], least: ['-20'], worst: ['-30']
};
export const text = `// Written by scripts/formulas.mjs. Change the formulas there.\nexport const FORMULAS = ${JSON.stringify(Object.fromEntries(Object.entries(FORMULAS).map(([name, [tex, displayMode = false]]) => [name, katex.renderToString(tex, { displayMode })])), null, '\t')};\n`;
if (process.argv[1] === import.meta.filename) process.stdout.write(text);
