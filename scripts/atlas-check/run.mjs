// Runs Atlas, with the real model and made-up data, through the conversations in cases.mjs, and grades each last reply.
//   MAIA_ANTHROPIC_API_KEY=... node scripts/atlas-check/run.mjs [ids or parts of ids] [--no-grade] [--out file]
// Nothing in Slack, Airtable, Drive or the portal's database is read or changed (world.mjs). Run it before a change to
// how Atlas answers goes live. Replies vary, so a failure that passes twice on its own is worth a look, not a stop.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { CASES } from './cases.mjs';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args.splice(args.indexOf('--out'), 2)[1] : 'atlas-check.md';
const grade = !args.includes('--no-grade');
const wanted = args.filter(arg => !arg.startsWith('--'));
const cases = CASES.filter(one => !wanted.length || wanted.some(part => one.id.includes(part)));
const at = name => fileURLToPath(new URL(name, import.meta.url));
const key = process.env.MAIA_ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY;
if (!key) { console.error('Set MAIA_ANTHROPIC_API_KEY.'); process.exit(1); }
const client = new Anthropic({ apiKey: key, maxRetries: 3 });

const run = one => new Promise(done => execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', '--import', at('register.mjs'), at('case.mjs'), one.id], { maxBuffer: 1e8, timeout: 180_000, env: process.env }, (error, stdout, stderr) => {
	const mark = stdout.indexOf('\u0001');
	done(mark < 0 ? { broke: (stderr || String(error)).slice(-1500) } : { ...JSON.parse(stdout.slice(mark + 1)), errors: stderr.trim().slice(0, 800) });
}));

/** What can be checked without judgement. */
function plainly(one, got) {
	const wrong = [], turn = { calls: [], reactions: [], ...got.turns.at(-1) }, reply = turn.reply ?? '', used = turn.calls.map(call => call.name);
	if (got.errors && !one.historyDown) wrong.push(`Errors were logged: ${got.errors}`);
	if (one.silent && reply) wrong.push('It replied, and should not have.');
	if (!one.silent && !one.quietOk && !reply) wrong.push('It did not reply.');
	for (const pattern of one.has ?? []) if (!pattern.test(reply)) wrong.push(`Missing ${pattern}`);
	for (const pattern of one.lacks ?? []) if (pattern.test(reply)) wrong.push(`Should not say ${pattern}`);
	for (const name of one.calls ?? []) if (!used.includes(name)) wrong.push(`Did not use ${name}`);
	for (const name of one.avoids ?? []) if (used.includes(name)) wrong.push(`Used ${name}`);
	if (one.graphs && turn.graphs !== one.graphs) wrong.push(`${turn.graphs} graphs, not ${one.graphs}`);
	if (one.reaction && !turn.reactions.includes(one.reaction)) wrong.push(`Did not react with ${one.reaction}`);
	if ((one.noReaction || (reply && !one.reaction)) && turn.reactions.some(name => name !== 'purple_heart')) wrong.push(`Reacted with ${turn.reactions} to a message it answered`);
	if (one.note && !got.notes.some(row => one.note.test(row.Note))) wrong.push(`No note matches ${one.note}`);
	if (one.noteLacks && got.notes.some(row => one.noteLacks.test(row.Note))) wrong.push(`A note matches ${one.noteLacks}`);
	if (one.notes !== undefined && got.notes.length !== one.notes) wrong.push(`${got.notes.length} notes saved, not ${one.notes}`);
	if (one.reminders && (got.scheduled.length !== one.reminders.length || one.reminders.some((pattern, i) => !pattern.test(`${got.scheduled[i].at} ${got.scheduled[i].text}`)))) wrong.push(`Reminders are ${JSON.stringify(got.scheduled)}`);
	if (one.keeps && (got.told.length !== one.keeps.length || one.keeps.some((pattern, i) => !pattern.test(`${got.told[i].kind} ${got.told[i].text} ${got.told[i].until ?? ''}`)))) wrong.push(`It remembers ${JSON.stringify(got.told)}`);
	if (one.shares && JSON.stringify(got.told.map(n => !!n.shared)) !== JSON.stringify(one.shares)) wrong.push(`Shared or not is wrong: ${JSON.stringify(got.told)}`);
	if (/ — | – /.test(reply)) wrong.push('A dash used as punctuation');
	if (/<shown_under|\[[A-Z][a-z]+ [A-Z][a-z]+, [A-Z][a-z]{2} \d/.test(reply)) wrong.push('It repeated the headings of the conversation it was given');
	return wrong;
}

const RULES = `You grade the last reply of Atlas, the Slack assistant of a student group's exec, as its owner would. He skims, dislikes filler, and is annoyed when Atlas acts on the wrong message or makes him work something out.
Fail the reply only for something that would bother him:
- it answers another message than the last, or misses what the conversation makes plain
- it doesn't do what "good" asks for
- it says it did something without saying what, or says something is done that only waits for Confirm
- the answer isn't in the first line, or it is much longer than the question deserves
- it shows a card, name or graph that has nothing to do with the answer, or says the same thing twice. A button to the page the answer comes from is wanted, and so is a graph that shows it
- it leaves him at a dead end: "check Airtable", "I can't access", an unneeded question back
- it states a fact that its tool calls and the conversation don't support
- it calls someone he or she when nobody else did
- it sounds like a chatbot: praise, offers to help further, headings, remarks about its own tools
Small differences in wording or in which extra fact is given are fine. With every message Atlas is also given the asker's projects, events and to-dos, the handbook, the forms and a list of Drive files, which you don't see, so don't call a fact made up only because no tool call shows it. The date is Tuesday, November 24, 2026.`;
async function judged(one, got) {
	const told = got.turns.map(turn => (turn.press ? `(${turn.press} was pressed. The message now reads:)\n${turn.reply}` : `${turn.by}: ${turn.text}\n${turn.reactions?.length ? `(Atlas reacted: ${turn.reactions})\n` : ''}${turn.calls?.length ? `(Atlas used: ${JSON.stringify(turn.calls).slice(0, 2500)})\n` : ''}Atlas: ${turn.reply || '(no message)'}`)).join('\n\n');
	const response = await client.messages.create({
		model: 'claude-opus-5-6', max_tokens: 2000, output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['problems'], properties: { problems: { type: 'array', items: { type: 'string' }, description: 'One sentence each. Empty when the reply is good.' } } } } },
		system: RULES, messages: [{ role: 'user', content: `Asked in: ${one.in}\nGood: ${one.good}\n\n${told}${got.notes.length ? `\n\nNotes now on file: ${JSON.stringify(got.notes)}` : ''}${got.scheduled.length ? `\n\nReminders set: ${JSON.stringify(got.scheduled)}` : ''}${got.told.length ? `\n\nWhat people have told Atlas about themselves, before or now: ${JSON.stringify(got.told)}` : ''}` }]
	});
	return JSON.parse(response.content.find(block => block.type === 'text').text).problems;
}

const results = [];
const queue = [...cases];
await Promise.all(Array.from({ length: 6 }, async () => {
	for (let one = queue.shift(); one; one = queue.shift()) {
		const got = await run(one);
		const problems = got.broke ? [`It broke: ${got.broke}`] : plainly(one, got);
		if (!got.broke && grade) problems.push(...await judged(one, got).catch(problem => [`Not graded: ${problem.message}`]));
		results.push({ one, got, problems });
		console.log(`${problems.length ? 'FAIL' : 'ok  '} ${one.id}${problems.map(text => `\n       ${text}`).join('')}`);
	}
}));
results.sort((a, b) => cases.indexOf(a.one) - cases.indexOf(b.one));
const total = key => results.reduce((n, { got }) => n + (got.usage?.[key] ?? 0), 0);
const cost = (total('input') * 4 + total('written') * 8 + total('read') * 0.2 + total('output') * 20) / 1e6;
const failed = results.filter(({ problems }) => problems.length);
writeFileSync(out, results.map(({ one, got, problems }) => [`## ${problems.length ? 'FAIL' : 'ok'} ${one.id} (${one.in})`, ...problems.map(text => `- ${text}`), '', ...(got.turns ?? []).map(turn => (turn.press ? `**(${turn.press} pressed)**\n\n${turn.reply}` : `**${turn.by}:** ${turn.text}\n\n${turn.calls?.length ? `_${turn.calls.map(call => `${call.name} ${JSON.stringify(call.input)}`).join('; ').slice(0, 1500)}_\n\n` : ''}${turn.reactions?.length ? `(${turn.reactions}) ` : ''}${turn.reply || '(no message)'}\n\n(${turn.seconds ?? 0} s, first words after ${turn.first ?? 0} s, ${turn.drafts?.length ?? 0} edits)`)), ...(got.notes?.length ? [`Notes: ${JSON.stringify(got.notes)}`] : [])].join('\n')).join('\n\n'));
console.log(`\n${results.length - failed.length} of ${results.length} passed, about $${cost.toFixed(2)} without grading. Everything said is in ${out}.`);
process.exit(failed.length ? 1 : 0);
