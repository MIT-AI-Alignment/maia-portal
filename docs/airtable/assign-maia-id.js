// Airtable automation script: give a new form submission its MAIA ID.
//
// Use in any program base. Trigger: "When a form is submitted" (or "When a record is created").
// Action: "Run a script" with these input variables:
//   recordId   the submission's Airtable record ID
//   email      the email the person typed in
//   firstName  optional
//   lastName   optional
// The submission's table needs a single line text field called "MAIA ID", which this fills in.
//
// It looks the person up in [GT] MAIA People: an @mit.edu address by its Kerberos, anything else
// by every email on file. Someone who merged into another row gets the surviving row's ID. Someone
// new is added to [GT] MAIA People with the next ID. Nothing in [GT] MAIA People is ever changed
// for someone already there.
//
// The token is an Airtable secret named maia-people-token (Builder Hub, Secrets: airtable.com/create/secrets),
// so it is never written in the script. It can only read and write records in [GT] MAIA People.

const TOKEN = await input.secret('maia-people-token');
const GT = 'appsXTn00J4MHSPWb';
const PEOPLE = 'tblNp7yj8b90SOEXk';
const SUBMISSIONS = 'PASTE_TABLE_NAME_HERE'; // the table this automation watches

const { recordId, email, firstName = '', lastName = '' } = input.config();
const api = `https://api.airtable.com/v0/${GT}/${PEOPLE}`;
const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function call(url, options = {}) {
	const response = await fetch(url, { ...options, headers });
	if (!response.ok) throw new Error(`[GT] MAIA People answered ${response.status}: ${await response.text()}`);
	return response.json();
}
const find = async formula =>
	(await call(`${api}?${query({ filterByFormula: formula, pageSize: '10' })}`)).records;
// Airtable's script runner has fetch but not URLSearchParams.
const query = params => Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
const quoted = text => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const address = String(email ?? '').trim().toLowerCase().replace(/\s+/g, '');
if (!/^[^@]+@[^@]+\.[^@]+$/.test(address)) throw new Error(`Not an email address: "${email}"`);
const kerberos = address.endsWith('@mit.edu') ? address.slice(0, -'@mit.edu'.length) : '';

// 1. Someone already there.
const matches = await find(
	kerberos
		? `LOWER({Kerberos}) = ${quoted(kerberos)}`
		: `OR(LOWER({MIT Email}) = ${quoted(address)}, LOWER({Personal Email}) = ${quoted(address)}, FIND(${quoted(address)}, LOWER({Other Emails} & '')))`
);
let person = matches[0];
// A row merged into another stands for that one.
for (let hops = 0; person?.fields['Merged Into']?.length && hops < 5; hops++)
	person = await call(`${api}/${person.fields['Merged Into'][0]}`);
if (matches.length > 1) console.log(`More than one row matched ${address}; used ${person.fields['MAIA ID']}. Worth merging.`);

// 2. Someone new: the next ID, checked afterwards in case two forms were submitted at once.
if (!person) {
	const newest = await call(`${api}?${query({ 'sort[0][field]': 'MAIA ID', 'sort[0][direction]': 'desc', maxRecords: '1' })}`);
	let next = Number(newest.records[0]?.fields['MAIA ID']?.slice(1) ?? 0) + 1;
	const fields = {
		'MAIA ID': `M${String(next).padStart(5, '0')}`,
		'First Name': String(firstName).trim(),
		'Last Name': String(lastName).trim(),
		'Full Name': `${String(firstName).trim()} ${String(lastName).trim()}`.trim(),
		...(kerberos ? { Kerberos: kerberos, 'MIT Email': address } : { 'Personal Email': address })
	};
	person = (await call(api, { method: 'POST', body: JSON.stringify({ records: [{ fields }], typecast: true }) })).records[0];
	for (let tries = 0; tries < 5; tries++) {
		const same = await find(`{MAIA ID} = ${quoted(person.fields['MAIA ID'])}`);
		const first = same.sort((a, b) => a.createdTime.localeCompare(b.createdTime))[0];
		if (same.length < 2 || first.id === person.id) break;
		next += 1;
		person = await call(`${api}/${person.id}`, { method: 'PATCH', body: JSON.stringify({ fields: { 'MAIA ID': `M${String(next).padStart(5, '0')}` } }) });
	}
}

// 3. Write the ID onto the submission.
await base.getTable(SUBMISSIONS).updateRecordAsync(recordId, { 'MAIA ID': person.fields['MAIA ID'] });
output.set('maiaId', person.fields['MAIA ID']);
