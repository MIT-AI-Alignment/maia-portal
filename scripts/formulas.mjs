// Typesets the formulas in the forecasts' scoring details, so that the page carries no math library, only KaTeX's stylesheet.
//   node scripts/formulas.mjs > src/lib/portal/formulas.ts
import katex from 'katex';

const FORMULAS = {
	chance: ['S = 10\\left[1 - 4(1-q)^2\\right]', true],
	number: ['\\begin{gathered} S = 10\\log_{10} f(x) \\\\[4pt] f(x) \\propto e^{-(x-m)^2 / 2\\sigma^2} \\end{gathered}', true],
	q: ['q'], f: ['f'], x: ['x'], m: ['m'], sigma: ['\\sigma'],
	chances: ['-30 \\le S \\le 10'], numbers: ['-20 \\le S \\le 10']
};
export const text = `// Written by scripts/formulas.mjs. Change the formulas there.\nexport const FORMULAS = ${JSON.stringify(Object.fromEntries(Object.entries(FORMULAS).map(([name, [tex, displayMode = false]]) => [name, katex.renderToString(tex, { displayMode })])), null, '\t')};\n`;
if (process.argv[1] === import.meta.filename) process.stdout.write(text);
