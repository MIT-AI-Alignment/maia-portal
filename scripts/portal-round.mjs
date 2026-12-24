// Prints the SQL that adds a forecasting round's questions to the portal. Running it again changes nothing already there,
// unless `--update` is given: then a question already there takes the file's words, scale and dates. Answers and forecasts are never touched.
//   node --experimental-strip-types scripts/portal-round.mjs welcome-2027 > tmp/welcome-2027.sql
const [id, update] = process.argv.slice(2);
const again = update === '--update' ? `update set ${['title', 'detail', 'today', 'closes', 'settles', 'ask', 'round'].map(column => `${column} = excluded.${column}`).join(', ')}` : 'nothing';
const { QUESTIONS: rows } = await import(`../src/lib/portal/rounds/${id}.ts`);
const text = value => (value === undefined ? 'null' : `'${String(value).replaceAll("'", "''")}'`);
for (const q of rows) {
	console.log(`insert into portal.questions (id, title, detail, topic, closes, at, round, today, settles, ask) values (${[q.id, q.title, q.detail, q.topic, q.closes, q.at, q.round, q.today, q.settles].map(text).join(', ')}, ${q.ask ? `${text(JSON.stringify(q.ask))}::jsonb` : 'null'}) on conflict (id) do ${again};`);
}
