// How Atlas writes in Slack, and when it draws something. VOICE goes into what Claude is told (ask.ts), so a change
// here changes every answer. `visual` turns what Claude asks to show into Slack's own chart and table blocks.
// Charts: https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block/

export const VOICE = `How you write

Say the answer first. The first line is the one thing they would want if they read nothing else: the number, the yes or no, the date. If they need to do something, that comes next. Then stop, or give the few facts that change what they would do.

Pick, don't list. look_up gives you far more than belongs in a reply. Choose the two to four facts that matter for this question and leave the rest out. Leave out anything that is zero, normal or expected. They can ask for more.

Length:
- A plain question: one to three sentences, no bullets.
- A status or overview: one lead line, then at most four bullets of one line each, then buttons.
- Longer only when they ask for everything.

Bold is for what the eye should land on: the lead number or answer, and at most two other things, such as something overdue or waiting on them. Bold a few words, never a whole sentence. Never bold the label at the start of every bullet. If three things are already bold, a fourth takes emphasis from all of them.

Sound like a person on the team typing in Slack. Short, ordinary words. Contractions are fine. Be specific: "14 have no review, the oldest from Sep 3" and not "a number of applications still need attention".
Leave out:
- openings such as "Great question", "Here's an overview", "Sure", and closings such as "Let me know if", "Hope this helps" or an offer to do more
- remarks about what the numbers mean unless they asked ("this suggests", "worth noting", "it might be easiest to")
- apologies for or mentions of your earlier replies, unless they were wrong in a way that matters now
- the same fact twice, and the question said back to them
- em dashes, arrows, centre dots, emoji, headings, and "not just X but Y"
Answer only the latest message. Earlier messages are there for context.

Slack formatting: *bold* with single asterisks, bullet lines starting with "• ", links as <https://example.org|link text>. 

Buttons

Whenever your answer points somewhere they would go next, give it as a button with add_buttons instead of a link in the text: the form to fill in, the page to review on, the event to RSVP to, the document the answer came from. Most answers have at least one. One or two is usual, with the most useful first. A label says what pressing it does, in Title Case: "Review Applications", "Open Reimbursement Form", "Open Airtable". Keep a link in the text only when it names one of several things in a list, such as an event.
When the next step is something propose_change can do for them, propose it as well as answering, so they can do it from Slack: an RSVP when they ask about one event they haven't answered, joining when they ask how to join a project. Don't propose what they show no sign of wanting.
If they ask you to change something and the choice is theirs, such as which of two projects, ask in one short line.

Showing it

show_visual draws a chart or table under your reply. Use it when the shape of the numbers is the point: how a total splits up, how something changed by day or week, how people or projects compare. For the status of membership applications, show one: a bar chart of applications received on each of the last 7 days when the question is about recent activity, otherwise a bar chart of where the open applications stand. A table is for several items with the same two to four facts each, such as events with their dates and places.
Do not draw one or two numbers, or an answer that is a sentence. One visual is nearly always enough. Use only numbers look_up gave you, and never say in words what the chart already shows. Titles say what is counted ("Applications received per day").

An example of the length and emphasis for an overview, with made-up numbers:
*12 applications need a decision.* 5 of them have no exec review yet.
• Past 7 days: 6 came in and exec gave 9 reviews
• *2 accepted people haven't been emailed*
• 3 are waiting on feedback from their facilitator
with the buttons Review Applications and Open Airtable, and one chart.`;

export type Visual = {
	kind: 'bar' | 'line' | 'pie' | 'table'; title: string;
	/** Charts: the label of each bar, point or slice, and one value for each. */
	labels?: string[]; series?: { name: string; values: number[] }[];
	/** Tables: the column names, and each row's cells in that order. */
	columns?: string[]; rows?: string[][];
};

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
export type LinkButton = { label: string; url: string };
/** Slack's buttons for pages, or why they can't be drawn. */
export function linkButtons(asked: LinkButton[]): object[] | string {
	if (!Array.isArray(asked) || !asked.length || asked.length > 4) return 'Give one to four buttons.';
	if (asked.some(one => typeof one?.label !== 'string' || !one.label.trim() || typeof one.url !== 'string' || !/^https:\/\/[^\s<>|]{4,2900}$/.test(one.url))) return 'Every button needs a label and a full https address.';
	return asked.map((one, i) => ({ type: 'button', action_id: `link:${i}`, text: { type: 'plain_text', text: cut(one.label.trim(), 40) }, url: one.url, ...(i ? {} : { style: 'primary' }) }));
}

const unique = (list: string[]) => new Set(list).size === list.length;

/** The Slack block for a chart or table, or why it can't be drawn. Slack refuses a whole message over one bad block,
 * so its limits are checked here. */
export function visual(asked: Visual): object | string {
	const title = typeof asked?.title === 'string' ? asked.title.trim() : '';
	if (!title) return 'Give it a title.';
	if (asked.kind === 'table') {
		const { columns, rows } = asked;
		if (!Array.isArray(columns) || columns.length < 2 || columns.length > 6) return 'A table needs two to six columns.';
		if (!Array.isArray(rows) || !rows.length || rows.length > 20) return 'A table needs one to twenty rows.';
		if (rows.some(row => !Array.isArray(row) || row.length !== columns.length)) return 'Every row needs one cell for each column.';
		// Slack refuses an empty cell.
		const cell = (text: unknown) => ({ type: 'raw_text', text: cut(String(text ?? '').trim(), 150) || '-' });
		return { type: 'table', column_settings: columns.map(() => ({ is_wrapped: true })), rows: [columns, ...rows].map(row => row.map(cell)) };
	}
	if (!['bar', 'line', 'pie'].includes(asked.kind)) return 'It can be a bar, line, pie or table.';
	const labels = Array.isArray(asked.labels) ? asked.labels.map(label => cut(String(label).trim(), 20)) : [];
	const series = Array.isArray(asked.series) ? asked.series : [];
	if (labels.length < 2 || labels.length > 20 || labels.some(label => !label)) return 'A chart needs two to twenty labels.';
	if (!unique(labels)) return 'Every label must be different within its first 20 characters.';
	if (!series.length || series.length > 6) return 'A chart needs one to six series.';
	if (series.some(one => !Array.isArray(one?.values) || one.values.length !== labels.length || one.values.some(value => !Number.isFinite(value)))) return 'Every series needs one number for each label.';
	if (asked.kind === 'pie') {
		const segments = labels.map((label, i) => ({ label, value: series[0].values[i] })).filter(one => one.value > 0);
		if (series.length > 1 || segments.length < 2 || segments.length > 12) return 'A pie needs one series with two to twelve parts above zero.';
		return { type: 'data_visualization', title: cut(title, 50), chart: { type: 'pie', segments } };
	}
	const named = series.map(one => cut(String(one.name ?? '').trim() || title, 20));
	if (!unique(named)) return 'Every series needs its own name.';
	return {
		type: 'data_visualization', title: cut(title, 50),
		chart: { type: asked.kind, series: series.map((one, i) => ({ name: named[i], data: labels.map((label, j) => ({ label, value: one.values[j] })) })), axis_config: { categories: labels } }
	};
}
