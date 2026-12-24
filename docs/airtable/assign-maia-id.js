// Airtable automation script: give a new form submission its MAIA ID.
//
// Use in any program base. Trigger: "When a form is submitted" (or "When a record is created").
// Action: "Run a script" with these input variables:
//   recordId    the submission's Airtable record ID
//   table       the name of the table this automation watches
//   email       the email the person typed in
//   otherEmail  optional: a second address the form asks for (a personal one next to an MIT one)
//   firstName   optional
//   lastName    optional
//   name        optional: a full name, for forms that ask for it in one field
//   idField     optional: the field to fill in, "Person" unless given
//   lookupOnly  optional: "yes" to leave the field empty for someone not in MAIA People instead of
//               adding them (someone a form only mentions, such as the person a referral is about)
// The submission's table needs a single line text field called "Person" (or idField), which this fills in.
// Tables the portal fills every two hours (src/lib/server/portal/personColumn.ts) don't need this automation.
//
// It looks the person up in MAIA People by every email on file, and an @mit.edu address by its
// Kerberos too, using both addresses when the form gives two. Someone who merged into another row
// gets the surviving row's ID. Someone already there who typed an address MAIA People doesn't have
// yet gets it saved on their row (MIT Email, else Personal Email, else Other Emails), so one person
// keeps one row. Someone new is added to MAIA People with the next ID. Names are never used to match:
// a new row whose name someone else already has goes to Match review for a person to check.
//
// The token is an Airtable secret named maia-people-token (Builder Hub, Secrets: airtable.com/create/secrets),
// so it is never written in the script. It can only read and write records in MAIA People.

const TOKEN = await input.secret('maia-people-token');
const GT = 'appsXTn00J4MHSPWb';
const PEOPLE = 'tblNp7yj8b90SOEXk';
const MATCH_REVIEW = 'tblvIDGuN4T9sM8s5';

// Airtable allows input.config() to be called only once.
const config = input.config();
const { recordId, table, email, otherEmail = '', name = '', lookupOnly = '' } = config;
let { firstName = '', lastName = '' } = config;
if (!firstName && !lastName && name) [firstName, ...lastName] = String(name).trim().split(/\s+/);
if (Array.isArray(lastName)) lastName = lastName.join(' ');
// A table whose column hasn't been renamed yet still calls it MAIA ID.
const idField = config.idField || (base.getTable(table).fields.some(field => field.name === 'Person') ? 'Person' : 'MAIA ID');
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
	const clean = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, '');
	const isAddress = value => /^[^@]+@[^@]+\.[^@]+$/.test(value);
	const address = clean(email);
	if (!isAddress(address)) {
		if (lookupOnly) return console.log(`Not an email address, nothing to look up: "${email}"`);
		throw new Error(`Not an email address: "${email}"`);
	}
	const given = [...new Set([address, clean(otherEmail)].filter(isAddress))];
	const kerberosOf = value => (value.endsWith('@mit.edu') ? value.slice(0, -'@mit.edu'.length) : '');
	const kerberos = kerberosOf(address);
	const others = fields => String(fields['Other Emails'] ?? '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
	const onFile = fields => [fields['MIT Email'], fields['Personal Email']].map(value => String(value ?? '').toLowerCase()).filter(Boolean).concat(others(fields));
	const holds = (fields, value) => onFile(fields).includes(value) || (kerberosOf(value) && String(fields.Kerberos ?? '').toLowerCase() === kerberosOf(value));

	// 1. Someone already there, by any address the form gives. Other Emails is checked word by word, so
	// one address that contains another doesn't match.
	const matches = (await find(`OR(${given.flatMap(value => [
		...(kerberosOf(value) ? [`LOWER({Kerberos}) = ${quoted(kerberosOf(value))}`] : []),
		`LOWER({MIT Email}) = ${quoted(value)}`, `LOWER({Personal Email}) = ${quoted(value)}`, `FIND(${quoted(value)}, LOWER({Other Emails} & ''))`
	]).join(', ')})`)).filter(row => given.some(value => holds(row.fields, value)));
	// The address typed first decides between rows; a row merged into another stands for that one.
	let person = matches.find(row => holds(row.fields, address)) ?? matches[0];
	for (let hops = 0; person?.fields['Merged Into']?.length && hops < 5; hops++)
		person = await call(`${api}/${person.fields['Merged Into'][0]}`);
	if (new Set(matches.map(row => row.fields['MAIA ID'])).size > 1)
		console.log(`More than one row matched ${given.join(' and ')}: ${matches.map(row => row.fields['MAIA ID']).join(', ')}; used ${person.fields['MAIA ID']}. Worth merging.`);

	// Save any address they typed that their row doesn't have yet.
	if (person) {
		const add = {};
		const kept = [...others(person.fields)];
		for (const value of given.filter(value => !holds(person.fields, value))) {
			if (kerberosOf(value) && !person.fields['MIT Email'] && !add['MIT Email']) {
				add['MIT Email'] = value;
				if (!person.fields.Kerberos) add.Kerberos = kerberosOf(value);
			} else if (!person.fields['Personal Email'] && !add['Personal Email']) add['Personal Email'] = value;
			else kept.push(value);
		}
		if (kept.length > others(person.fields).length) add['Other Emails'] = kept.join('\n');
		if (Object.keys(add).length) {
			person = await call(`${api}/${person.id}`, { method: 'PATCH', body: JSON.stringify({ fields: add }) });
			console.log(`Saved ${Object.values(add).join(', ')} on ${person.fields['MAIA ID']}.`);
		}
	}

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
		const second = given.find(value => value !== address);
		if (second && kerberosOf(second) && !fields['MIT Email']) Object.assign(fields, { Kerberos: kerberosOf(second), 'MIT Email': second });
		else if (second && !fields['Personal Email']) fields['Personal Email'] = second;
		else if (second) fields['Other Emails'] = second;
		person = (await call(api, { method: 'POST', body: JSON.stringify({ records: [{ fields }], typecast: true }) })).records[0];
		for (let tries = 0; tries < 5; tries++) {
			const same = await find(`{MAIA ID} = ${quoted(person.fields['MAIA ID'])}`);
			const first = same.sort((a, b) => a.createdTime.localeCompare(b.createdTime))[0];
			if (same.length < 2 || first.id === person.id) break;
			next += 1;
			person = await call(`${api}/${person.id}`, { method: 'PATCH', body: JSON.stringify({ fields: { 'MAIA ID': `M${String(next).padStart(5, '0')}` } }) });
		}
		// Someone else already has this name: a person checks in Match review whether it is the same person.
		const named = fields['Full Name'] ? (await find(`AND(LOWER(TRIM({Full Name})) = ${quoted(fields['Full Name'].toLowerCase())}, {MAIA ID} != ${quoted(person.fields['MAIA ID'])})`))
			.filter(row => !row.fields['Merged Into']?.length) : [];
		if (named.length) {
			const ids = named.map(row => row.fields['MAIA ID']).join(', ');
			await call(`https://api.airtable.com/v0/${GT}/${MATCH_REVIEW}`, { method: 'POST', body: JSON.stringify({ typecast: true, records: [{ fields: {
				Summary: `${fields['Full Name']} (${person.fields['MAIA ID']}) shares a name with ${ids}`,
				'Candidate Person': named.map(row => row.id),
				'Source Name': fields['Full Name'],
				'Source Emails': given.join('\n'),
				Kind: 'Possible duplicate',
				Reason: `New row ${person.fields['MAIA ID']} from a form in ${table} has the same name as ${ids} but no address in common.`,
				Status: 'To review',
				'Source Table': table,
				'Source Key': `form:${recordId}`,
				Date: new Date().toISOString().slice(0, 10)
			} }] }) });
			console.log(`Same name as ${ids}; added to Match review.`);
		}
	}

	// 3. Write the ID onto the submission.
	await base.getTable(table).updateRecordAsync(recordId, { [idField]: person.fields['MAIA ID'] });
	output.set('maiaId', person.fields['MAIA ID']);
})();
