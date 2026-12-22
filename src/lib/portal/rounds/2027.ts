// The 2027 round. Figures under `today` were looked up on 22 December 2026.
import { dayNumberOf } from '../rounds.ts';
import type { Question } from '../model.ts';

type Entry = Pick<Question, 'id' | 'title' | 'detail' | 'today' | 'settles' | 'ask'> & { topic?: 'MAIA' };
const entries: Entry[] = [
	{
		id: '2027-openai-s1', title: 'Will OpenAI file publicly for an IPO by March 31?', settles: '2027-03-31',
		detail: 'Yes if a public S-1 from OpenAI is on the SEC’s EDGAR by the end of March 31, 2027. The confidential draft does not count.',
		today: 'OpenAI sent the SEC a confidential draft in June 2026. The Information reports a public filing planned for late February.'
	},
	{
		id: '2027-openai-ipo', title: 'When will OpenAI’s shares start trading?', settles: '2027-12-31',
		detail: 'The first day OpenAI’s shares trade on a stock exchange.',
		today: 'Not listed. Spring 2027 is reported, not announced.',
		ask: { kind: 'date', min: dayNumberOf('2027-01-08'), max: dayNumberOf('2028-01-01'), over: 'Not in 2027' }
	},
	{
		id: '2027-anthropic-q1', title: 'How much revenue will Anthropic report for January to March?', settles: '2027-05-31',
		detail: 'Total revenue for the first quarter of 2027, from Anthropic’s earnings release or 10-Q.',
		today: '$16.96 billion in July to September 2026. Analysts expect about $21.8 billion for October to December.',
		ask: { kind: 'number', min: 12, max: 60, log: true, before: '$', after: ' billion' }
	},
	{
		id: '2027-anthropic-run-rate', title: 'What will Anthropic’s revenue run rate be?', settles: '2027-12-31',
		detail: 'The latest annualized run rate Anthropic itself has published by December 31, 2027. If it has published none since June 30, four times its July to September 2027 revenue.',
		today: '$81 billion on October 31, 2026.',
		ask: { kind: 'number', min: 50, max: 800, log: true, before: '$', after: ' billion' }
	},
	{
		id: '2027-openai-run-rate', title: 'What will OpenAI’s revenue run rate be?', settles: '2027-12-31',
		detail: 'The latest annualized revenue by December 31, 2027 that OpenAI has published or, failing that, that the Wall Street Journal, the Financial Times, Bloomberg, Reuters or The Information has reported.',
		today: 'About $50 billion at the end of November 2026, per the Wall Street Journal.',
		ask: { kind: 'number', min: 30, max: 400, log: true, before: '$', after: ' billion' }
	},
	{
		id: '2027-anthropic-value', title: 'What will Anthropic be worth at the end of the year?', settles: '2027-12-31',
		detail: 'Market value of ANT at the close on December 31, 2027, as shown on companiesmarketcap.com.',
		today: 'About $2 trillion on December 21, 2026. It listed at $83 a share in November.',
		ask: { kind: 'number', min: 0.4, max: 10, log: true, before: '$', after: ' trillion' }
	},
	{
		id: '2027-millennium', title: 'How many more Millennium Prize Problems will someone announce as solved?', settles: '2027-12-31',
		detail: 'Of the four with no claim to a full solution yet: P versus NP, the Hodge conjecture, Birch and Swinnerton-Dyer, and Yang–Mills with its mass gap. One counts if a full solution is announced in 2027 and Nature, Science, Quanta or the New York Times reports it as a serious claim. It does not have to be confirmed.',
		today: 'Proofs of the Riemann hypothesis and Navier–Stokes were announced in 2026 and are still being reviewed. For Yang–Mills only the existence half has been claimed.',
		ask: { kind: 'number', min: 0, max: 4, step: 1 }
	},
	{
		id: '2027-peer-review', title: 'Will a journal accept a proof of the Riemann hypothesis or Navier–Stokes?', settles: '2027-12-31',
		detail: 'Yes if a peer-reviewed mathematics journal has accepted or published a full solution to either Millennium problem by December 31, 2027.',
		today: 'Several AI-written proofs have passed machine checks. None has been refereed.'
	},
	{
		id: '2027-eci', title: 'What will the top score on the Epoch Capabilities Index be on June 30?', settles: '2027-06-30',
		detail: 'The highest score on Epoch AI’s index of general capability, as shown on epoch.ai on June 30, 2027. If Epoch rescales the index, its own conversion to today’s scale is used.',
		today: '177, by GPT-Ada, on December 21, 2026.',
		ask: { kind: 'number', min: 177, max: 217, step: 1 }
	},
	{
		id: '2027-metr', title: 'What will the longest METR time horizon be by September 30?', settles: '2027-09-30',
		detail: 'The highest 50% time horizon METR has published for any model by September 30, 2027: the length of task, in human working time, that the model completes half the time. METR’s central estimate across all its tasks is used, not one for a subset.',
		today: '40 hours, for GPT-6 Astra, in November 2026. METR puts the doubling time at about 3.6 months, with wide error bars.',
		ask: { kind: 'number', min: 40, max: 4000, log: true, after: ' hours' }
	},
	{
		id: '2027-capex', title: 'How much will the four largest cloud companies spend on capex in July to September?', settles: '2027-11-15',
		detail: 'Purchases of property and equipment by Microsoft, Alphabet, Amazon and Meta together, from their cash-flow statements for the third calendar quarter of 2027.',
		today: '$201.9 billion in July to September 2026.',
		ask: { kind: 'number', min: 120, max: 500, log: true, before: '$', after: ' billion' }
	},
	{
		id: '2027-unemployment', title: 'What will US unemployment be in June?', settles: '2027-07-31',
		detail: 'The seasonally adjusted rate for June 2027, as first published by the Bureau of Labor Statistics in July.',
		today: '4.0% in November 2026.',
		ask: { kind: 'number', min: 3, max: 7, step: 0.1, after: '%' }
	},
	{
		id: '2027-federal-law', title: 'Will a US law require government testing of frontier AI models?', settles: '2027-12-31',
		detail: 'Yes if a federal law enacted in 2027 requires developers of the most capable models to have them tested or approved by the government before release. An executive order does not count.',
		today: 'The SAFE AI Act and the MONITOR Act would do this. Neither has had a vote. Democrats take over Congress in January.'
	},
	{
		id: '2027-pause', title: 'Will an AI company say it paused training a frontier model over safety?', settles: '2027-12-31',
		detail: 'Yes if OpenAI, Anthropic or Google DeepMind says officially that it paused training a frontier model during 2027 for safety or security reasons.',
		today: 'OpenAI’s impact report says it paused twice in 2026.'
	},
	{
		id: '2027-aisf', title: 'How many people will apply to AISF in the fall?', settles: '2027-09-30', topic: 'MAIA',
		detail: 'Applications to MAIA’s AI Safety Fundamentals for Fall 2027, counted once the deadline has passed.',
		today: '353 in Fall 2026, up from 159 in Fall 2024.',
		ask: { kind: 'number', min: 100, max: 1200, log: true }
	}
];

export const QUESTIONS_2027: Question[] = entries.map(entry => ({ topic: 'AI', ...entry, round: '2027', closes: '2027-01-07T23:59:00-05:00', at: '2026-12-22T17:00:00-05:00' }));
