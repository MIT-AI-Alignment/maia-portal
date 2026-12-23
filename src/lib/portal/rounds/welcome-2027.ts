// "Welcome to 2027": ten questions, all settled on March 31. Figures under `today` were looked up on 23 December 2026.
// The scales leave room on both sides of today's figure, since a spread over the whole scale is what earns nothing (scoring.ts).
import type { Question } from '../model.ts';

const REPORTED = 'the Wall Street Journal, the Financial Times, Bloomberg, Reuters, CNBC or The Information';
type Entry = Pick<Question, 'id' | 'title' | 'detail' | 'today' | 'ask'>;
const entries: Entry[] = [
	{
		id: 'w27-openai-s1', title: 'Will OpenAI have filed publicly for an IPO by March 31?',
		detail: 'Yes if a public S-1 from OpenAI is on the SEC’s EDGAR. The confidential draft does not count.',
		today: 'It sent the SEC a confidential draft in June 2026. The Information reports that a public filing could come in late February.'
	},
	{
		id: 'w27-anthropic-value', title: 'What will Anthropic be worth on March 31?',
		detail: 'Market value of ANT at the close, as shown on companiesmarketcap.com.',
		today: 'About $2 trillion on December 22, at $137.85 a share.',
		ask: { kind: 'number', min: 0.8, max: 5, log: true, before: '$', after: ' trillion' }
	},
	{
		id: 'w27-anthropic-run-rate', title: 'What will Anthropic’s revenue run rate be?',
		detail: `The latest annualized revenue, as of March 31, that Anthropic has published or ${REPORTED} has reported.`,
		today: '$81 billion on October 31.',
		ask: { kind: 'number', min: 60, max: 300, log: true, before: '$', after: ' billion' }
	},
	{
		id: 'w27-openai-run-rate', title: 'What will OpenAI’s revenue run rate be?',
		detail: `The latest annualized revenue, as of March 31, that OpenAI has published or ${REPORTED} has reported.`,
		today: 'About $50 billion at the end of November, and flat for two months.',
		ask: { kind: 'number', min: 35, max: 120, log: true, before: '$', after: ' billion' }
	},
	{
		id: 'w27-nvidia', title: 'What will Nvidia’s share price be on March 31?',
		detail: 'NVDA at the close on Nasdaq, adjusted for any split after December 23.',
		today: '$134.93 on December 22, down 4.6% after Congress tightened chip export rules.',
		ask: { kind: 'number', min: 70, max: 260, log: true, before: '$' }
	},
	{
		id: 'w27-capex', title: 'How much did the four largest cloud companies spend on capex in October to December?',
		detail: 'Purchases of property and equipment by Microsoft, Alphabet, Amazon and Meta together, from the cash-flow statements they publish early in 2027. Finance leases are left out.',
		today: '$129.8 billion, $165.1 billion and $201.9 billion in the first three quarters of 2026.',
		ask: { kind: 'number', min: 160, max: 320, log: true, before: '$', after: ' billion' }
	},
	{
		id: 'w27-millennium', title: 'How many of the seven Millennium Prize Problems will be solved, or claimed as solved?',
		detail: 'One counts if a full proof or disproof has been announced by March 31, Quanta, Nature, Science or the New York Times has reported it as a serious claim, and it has not been withdrawn. It does not have to be refereed.',
		today: 'Four: Poincaré (proved in 2003), Navier–Stokes (OpenAI, September 8), Riemann (an Anthropic researcher, November 20) and Birch and Swinnerton-Dyer (OpenAI, December 19). The last three are checked in Lean but not refereed. That leaves P versus NP, Hodge, and Yang–Mills, where only existence has been claimed.',
		ask: { kind: 'number', min: 2, max: 7, step: 0.1 }
	},
	{
		id: 'w27-eci', title: 'What will the top score on the Epoch Capabilities Index be on March 31?',
		detail: 'The highest score on Epoch AI’s index of general capability, as shown on epoch.ai. If Epoch rescales the index, its own conversion to today’s scale is used.',
		today: '177, by GPT-Ada.',
		ask: { kind: 'number', min: 170, max: 200, step: 1 }
	},
	{
		id: 'w27-metr', title: 'What will the longest METR time horizon be?',
		detail: 'The highest 50% time horizon METR has published for any model by March 31: the length of task, in human working time, that the model completes half the time. METR’s central estimate across all its tasks is used.',
		today: '40 hours, for GPT-6 Astra, in November. METR puts the doubling time at about 3.6 months.',
		ask: { kind: 'number', min: 20, max: 640, log: true, after: ' hours' }
	},
	{
		id: 'w27-pause', title: 'Will an AI company say it paused training a frontier model over safety?',
		detail: 'Yes if OpenAI, Anthropic or Google DeepMind says officially, between January 1 and March 31, that it paused training a frontier model in 2027 for safety or security reasons.',
		today: 'OpenAI’s impact report in December says it paused twice in 2026.'
	}
];

export const QUESTIONS: Question[] = entries.map(entry => ({ topic: 'AI', ...entry, round: 'welcome-2027', closes: '2027-01-07T23:59:00-05:00', settles: '2027-03-31', at: '2026-12-23T04:00:00-05:00' }));
