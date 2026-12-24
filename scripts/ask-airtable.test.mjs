// What Atlas may read in Airtable, and what it asks Airtable for (src/lib/portal/askAirtable.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { BASES, readAirtable } from '../src/lib/portal/askAirtable.ts';

const layout = { tables: [
	{ id: 'tblA', name: 'Reimbursements', fields: [{ name: 'Name' }, { name: 'Amount' }, { name: 'Status' }, { name: 'PayPal' }, { name: 'Phone Number' }] },
	{ id: 'tblB', name: 'Feedback', fields: [{ name: 'Feedback' }] }, { id: 'tblC', name: 'Payroll 2026', fields: [{ name: 'Name' }] }
] };
const rows = [{ Name: 'One', Amount: '$5', Status: 'New', PayPal: 'SECRET', 'Phone Number': '617' }, { Name: 'Two', Amount: '$6', Status: 'New' }, { Name: 'Three', Amount: '$7', Status: 'Paid' }];
/** Answers as Airtable would, and keeps what was asked. */
function made(pages = [rows], open = true) {
	const asked = [];
	const get = async (base, path, params) => {
		asked.push({ path, params });
		if (path.startsWith('meta/')) { if (!open) throw new Error('403'); return layout; }
		const at = Number(params.find(([key]) => key === 'offset')?.[1] ?? 0);
		return { records: pages[at].map(fields => ({ fields })), ...(at + 1 < pages.length ? { offset: String(at + 1) } : {}) };
	};
	return { get, asked };
}
const read = (asked, dm = true, world = made()) => readAirtable(world.get, { base: 'operations', ...asked }, dm);

test('only the two bases are read, and held tables are never named or opened', async () => {
	const world = made();
	assert.match(await readAirtable(world.get, { base: 'appOTHER' }, true), /Only MAIA People/);
	assert.equal(world.asked.length, 0);
	assert.doesNotMatch(await read({}), /Feedback|Payroll/);
	for (const table of ['Feedback', 'payroll 2026']) {
		const one = made();
		assert.match(await read({ table }, true, one), /kept out/);
		assert.ok(one.asked.every(({ path }) => path.startsWith('meta/')), table);
	}
	assert.match(await read({ table: 'Feedback' }, true, made([rows], false)), /kept out/);
});

test('payment details are never given, and phone numbers only in a direct message', async () => {
	for (const dm of [true, false]) assert.doesNotMatch(await read({ table: 'Reimbursements' }, dm), /SECRET|PayPal/);
	assert.match(await read({ table: 'Reimbursements' }, true), /617/);
	assert.doesNotMatch(await read({ table: 'Reimbursements' }, false), /617|Phone/);
	const world = made();
	assert.match(await read({ table: 'Reimbursements', where: [{ field: 'PayPal', how: 'filled' }] }, true, world), /can't be given here/);
	assert.ok(world.asked.every(({ path }) => path.startsWith('meta/')));
	assert.match(await read({ table: 'Reimbursements', count_by: 'Phone Number' }, false), /only in a direct message/);
});

test('rows are counted over every page, and an unknown field names the real ones', async () => {
	assert.match(await read({ table: 'Reimbursements', count_by: 'Status' }, true, made([rows, rows])), /6 rows\.\nBy Status: New 4; Paid 2/);
	assert.match(await read({ table: 'Reimbursements', fields: ['Cost'] }), /no field Cost.*Name, Amount, Status/s);
	assert.match(await read({ table: 'Reimbursements' }, true, made([[]])), /0 rows.*Say what you looked for/s);
});

test('what is looked for is quoted for the formula', async () => {
	const world = made();
	await read({ table: 'Reimbursements', where: [{ field: 'name', how: 'contains', value: "O'Neil') OR TRUE() \\" }, { field: 'Status', how: 'empty' }] }, true, world);
	const formula = world.asked.at(-1).params.find(([key]) => key === 'filterByFormula')[1];
	assert.equal(formula, "AND(FIND('o\\'neil\\') or true() \\\\', LOWER({Name} & '')), ({Status} & '') = '')");
});

test('the link opens the table that was read, also without leave to read the layout', async () => {
	assert.match(await read({ table: 'Reimbursements' }), /^Table: https:\/\/airtable\.com\/app1M6JuPzwIFSo00\/tblA$/m);
	for (const [base, one] of Object.entries(BASES)) for (const [table, id] of Object.entries(one.tables)) {
		const said = await readAirtable(made([rows], false).get, { base, table }, true);
		assert.ok(said.endsWith(`Table: https://airtable.com/${one.id}/${id}`), `${table}: ${said.split('\n').at(-1)}`);
	}
});
