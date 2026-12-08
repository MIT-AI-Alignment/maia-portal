// Airtable automation script: give a new form submission its MAIA ID.
//
// Use in any program base. Trigger: "When a form is submitted" (or "When a record is created").
// Action: "Run a script" with these input variables:
//   recordId    the submission's Airtable record ID
//   table       the name of the table this automation watches
//   email       the email the person typed in
//   firstName   optional
//   lastName    optional
//   name        optional: a full name, for forms that ask for it in one field
//   idField     optional: the field to fill in, "MAIA ID" unless given
//   lookupOnly  optional: "yes" to leave the field empty for someone not in MAIA People instead of
//               adding them (someone a form only mentions, such as the person a referral is about)
// The submission's table needs a single line text field called "MAIA ID" (or idField), which this fills in.
//
// It looks the person up in MAIA People by every email on file, and an @mit.edu address by its
// Kerberos too. Someone who merged into another row gets the surviving row's ID. Someone
// new is added to MAIA People with the next ID. Nothing in MAIA People is ever changed
// for someone already there.
//
// The token is an Airtable secret named maia-people-token (Builder Hub, Secrets: airtable.com/create/secrets),
// so it is never written in the script. It can only read and write records in MAIA People.

const TOKEN = await input.secret('maia-people-token');
const GT = 'appsXTn00J4MHSPWb';
const PEOPLE = 'tblNp7yj8b90SOEXk';

// Airtable allows input.config() to be called only once.
const config = input.config();
const { recordId, table, email, name = '', idField = 'MAIA ID', lookupOnly = '' } = config;
let { firstName = '', lastName = '' } = config;
if (!firstName && !lastName && name) [firstName, ...lastName] = String(name).trim().split(/\s+/);
if (Array.isArray(lastName)) lastName = lastName.join(' ');
const api = `https://api.airtable.com/v0/${GT}/${PEOPLE}`;
const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function call(url, options = {}) {
	const response = await fetch(url, { ...options, headers });
	if (!response.ok) throw new Error(`MAIA People answered ${response.status}: ${await response.text()}`);
	return response.json();
}
const find = async formula =>
	(await call(`${api}?${query({ filterByFormula: formula, pageSize: '10' })}`)).records;
// Airtable's script runner has fetch but not URLSearchParams.
const query = params => Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
const quoted = text => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

// Wrapped in a function so that it can stop early.
await (async () => {
	const address = String(email ?? '').trim().toLowerCase().replace(/\s+/g, '');
	if (!/^[^@]+@[^@]+\.[^@]+$/.test(address)) {
		if (lookupOnly) return console.log(`Not an email address, nothing to look up: "${email}"`);
		throw new Error(`Not an email address: "${email}"`);
	}
	const kerberos = address.endsWith('@mit.edu') ? address.slice(0, -'@mit.edu'.length) : '';

	// 1. Someone already there.
	const matches = await find(
		`OR(${kerberos ? `LOWER({Kerberos}) = ${quoted(kerberos)}, ` : ''}LOWER({MIT Email}) = ${quoted(address)}, LOWER({Personal Email}) = ${quoted(address)}, FIND(${quoted(address)}, LOWER({Other Emails} & '')))`
	);
	let person = matches[0];
	// A row merged into another stands for that one.
	for (let hops = 0; person?.fields['Merged Into']?.length && hops < 5; hops++)
		person = await call(`${api}/${person.fields['Merged Into'][0]}`);
	if (matches.length > 1) console.log(`More than one row matched ${address}; used ${person.fields['MAIA ID']}. Worth merging.`);

	// 2. Someone new: the next ID, checked afterwards in case two forms were submitted at once.
	if (!person && lookupOnly) return console.log(`${address} is not in MAIA People; ${idField} left empty.`);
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
	await base.getTable(table).updateRecordAsync(recordId, { [idField]: person.fields['MAIA ID'] });
	output.set('maiaId', person.fields['MAIA ID']);
})();
