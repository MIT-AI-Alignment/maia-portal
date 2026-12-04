// Downloads profile photos named in an Airtable export of the Members table into
// static/portal-photos/ (ignored by git) and writes tmp/photos.json for
// scripts/portal-import.mjs. Airtable's file links expire after a couple of hours,
// so run this soon after exporting.
//
//   node scripts/portal-photos.mjs tmp/airtable-members.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const rows = JSON.parse(readFileSync(process.argv[2] ?? 'tmp/airtable-members.json', 'utf8'));
mkdirSync('static/portal-photos', { recursive: true });
const photos = {};
let failed = 0;
for (const row of rows) {
	const email = String(row.fields.Email ?? '').trim().toLowerCase();
	const file = Object.values(row.fields).find(value => Array.isArray(value) && value[0]?.type?.startsWith('image/'))?.[0];
	if (!email || !file) continue;
	const response = await fetch(file.thumbnails?.large?.url ?? file.url).catch(() => undefined);
	if (!response?.ok) { failed += 1; continue; }
	const name = `${row.id}.${(response.headers.get('content-type') ?? 'image/jpeg').split('/')[1].split(';')[0].replace('jpeg', 'jpg')}`;
	writeFileSync(`static/portal-photos/${name}`, Buffer.from(await response.arrayBuffer()));
	photos[email] = `/portal/api/photo/${name}`;
}
writeFileSync('tmp/photos.json', JSON.stringify(photos));
console.log(`${Object.keys(photos).length} photos saved, ${failed} could not be fetched`);

// Second source: the site's own public organizer profiles, for people the Members
// table has no headshot for. Local images are used as they are; remote ones are
// fetched. Written to tmp/photos-by-name.json as { name: path }.
const byName = {};
for (const profile of JSON.parse(readFileSync('src/lib/organizerPhotos2026.json', 'utf8'))) {
	if (profile.name && profile.imageUrl?.startsWith('/')) byName[profile.name] = profile.imageUrl;
}
for (const block of readFileSync('src/lib/people.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '').split(/\n\t'[a-z0-9-]+': \{/).slice(1)) {
	const field = key => block.match(new RegExp(`\\b${key}: '([^']*)'`))?.[1] ?? '';
	const [name, image, id] = [field('name'), field('imageUrl'), field('id')];
	if (!name || !image || byName[name]) continue;
	if (image.startsWith('/')) { byName[name] = image; continue; }
	if (!image.startsWith('https://')) continue;
	const response = await fetch(image).catch(() => undefined);
	if (!response?.ok || !response.headers.get('content-type')?.startsWith('image/')) continue;
	const file = `site-${id}.${response.headers.get('content-type').split('/')[1].split(';')[0].replace('jpeg', 'jpg')}`;
	writeFileSync(`static/portal-photos/${file}`, Buffer.from(await response.arrayBuffer()));
	byName[name] = `/portal/api/photo/${file}`;
}
writeFileSync('tmp/photos-by-name.json', JSON.stringify(byName));
console.log(`${Object.keys(byName).length} more from the site's organizer profiles`);
