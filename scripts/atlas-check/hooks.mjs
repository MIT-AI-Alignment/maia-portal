// Lets Node load the portal's server code as it is, outside SvelteKit: $env and $lib resolve, imports may leave off
// .ts, and the database is replaced by world.mjs.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = new URL('./', import.meta.url), src = new URL('../../src/', import.meta.url);
const file = url => {
	const path = fileURLToPath(url);
	return pathToFileURL([path, `${path}.ts`, `${path}.js`, `${path}/index.ts`].find(one => existsSync(one) && /\.\w+$/.test(one)) ?? path).href;
};
export async function resolve(name, context, next) {
	if (name === '$env/dynamic/private') return { url: new URL('env.mjs', here).href, shortCircuit: true };
	if (/^\.\/db(\.ts)?$/.test(name) && context.parentURL?.includes('/server/portal/')) return { url: new URL('db.mjs', here).href, shortCircuit: true };
	if (name.startsWith('$lib/')) return next(file(new URL(`lib/${name.slice(5)}`, src)), context);
	if (/^\.\.?\//.test(name) && context.parentURL?.startsWith(src.href)) return next(file(new URL(name, context.parentURL)), context);
	return next(name, context);
}
export async function load(url, context, next) {
	if (url.endsWith('.json')) return next(url, { ...context, importAttributes: { type: 'json' } });
	return next(url, context);
}
