// "Welcome to 2027": ten questions, all settled on March 31. Figures under `today` were looked up on 23 December 2026.
// They are asked in the order they stand here: AI models first, then the companies. The scales leave room on both sides of today's figure, since a spread over the whole scale is what earns nothing (scoring.ts).
import type { Question } from '../model.ts';

const REPORTED = 'the Wall Street Journal, the Financial Times, Bloomberg, Reuters, CNBC or The Information';
type Entry = Pick<Question, 'id' | 'title' | 'detail' | 'today' | 'ask'> & { /** Name and address of each page the figures under `today` came from. */ sources: [string, string][]; /** Words in `detail` or `today` that open a page. */ links?: [string, string][] };
const entries: Entry[] = [
	{
		id: 'w27-next-model', title: 'Will GPT-7 or Claude 6 be released by March 31?',
		detail: 'Yes if the public can use GPT-7 or any Claude 6 model, such as Claude Opus 6, in ChatGPT, Claude or either company’s API by March 31. It still counts if people have to pay for it. A preview that only invited people can use does not count, and neither does an update to the current generation, such as GPT-6.4 or Claude Opus 5.7.',
		today: 'Neither has been announced. The newest are GPT-6.3 Astra (December 11) and Claude Opus 5.6 (December 21).',
		sources: [['Polymarket on GPT-7', 'https://polymarket.com/event/gpt-7-released-byptptpt'], ['Polymarket on Claude 6', 'https://polymarket.com/event/claude-6-released-byptptpt'], ['Fello AI', 'https://felloai.com/gpt-7/']]
	},
	{
		id: 'w27-metr', title: 'What will the longest METR time horizon be?',
		detail: 'The 50% time horizon is the length of task, in human working time, that a model completes half the time. The answer is the highest one METR has published for any model by March 31. It is METR’s central estimate across all its tasks, or the lower bound if METR gives only that.',
		today: '40 hours, for GPT-6 Astra, in November, with a 95% interval of 13 to 2,645 hours. METR puts the doubling time at about 3.6 months.',
		links: [['METR', 'https://metr.org/blog/2026-11-20-q4-2026-capability-update/']],
		sources: [['METR', 'https://metr.org/blog/2026-11-20-q4-2026-capability-update/']],
		ask: { kind: 'number', min: 20, max: 640, log: true, after: ' hours' }
	},
	{
		id: 'w27-eci', title: 'What will the top score on the Epoch Capabilities Index be on March 31?',
		detail: 'The highest score on Epoch AI’s index of general capability, as shown on epoch.ai at the end of the day. If Epoch changes the index’s scale before then, the score is converted back to today’s scale with Epoch’s own conversion.',
		today: '177, by GPT-Ada on December 21. The top score was 172 in early November.',
		links: [['epoch.ai', 'https://epoch.ai/eci']],
		sources: [['Epoch AI', 'https://epoch.ai/eci'], ['Scores by model', 'https://www.benchleader.com/benchmarks/epoch_eci']],
		ask: { kind: 'number', min: 170, max: 200, step: 1 }
	},
	{
		id: 'w27-rli', title: 'What will the top score on the Remote Labor Index be on March 31?',
		detail: 'The highest automation rate on the leaderboard at labs.scale.com at the end of the day: the share of 240 real freelance projects where judges rate the AI’s work at least as good as the professional’s.',
		today: '52.9%, by Claude Opus 5.6 on December 21. The top score was 41.3% in November and 2.5% in October 2025.',
		links: [['labs.scale.com', 'https://labs.scale.com/leaderboard/rli']],
		sources: [['Scale leaderboard', 'https://labs.scale.com/leaderboard/rli'], ['OfficeChai', 'https://officechai.com/ai/claude-opus-5-6-matches-or-beats-human-professionals-on-52-9-of-real-freelance-projects-up-from-21-3-for-opus-5-5/'], ['Center for AI Safety', 'https://safe.ai/blog/significant-increase-in-digital-labor-automation']],
		ask: { kind: 'number', min: 45, max: 95, step: 0.5, after: '%' }
	},
	{
		id: 'w27-last-millennium', title: 'Will any of the three remaining Millennium Prize Problems have a claimed solution by March 31?',
		detail: 'The three are P versus NP, the Hodge conjecture, and Yang–Mills existence and mass gap. Yes if Quanta, Nature, Science or the New York Times has reported by March 31 that someone claims a full proof or disproof of one of them. The proof does not have to be peer reviewed. It does not count if by then it has been withdrawn, or one of those four has reported that it is wrong. A proof of a special case does not count, and neither does a proof of Yang–Mills existence without the mass gap.',
		today: 'As of December 23, nobody claims a full solution to any of the three. Yang–Mills and Hodge have claimed partial results, which do not count. Full solutions have been claimed for Navier–Stokes on September 8, the Riemann hypothesis on November 20, and Birch and Swinnerton-Dyer, as the prize states it, on December 19. Poincaré was proved in 2003. On December 21, Polymarket had Yang–Mills at 72%, Hodge at 62% and P versus NP at 44% to be solved by the end of 2027.',
		links: [['P versus NP', 'https://isitsolved.com/p-vs-np'], ['Hodge conjecture', 'https://isitsolved.com/hodge'], ['Yang–Mills existence and mass gap', 'https://isitsolved.com/yang-mills'], ['Navier–Stokes', 'https://openai.com/index/navier-stokes-solution/'], ['Riemann hypothesis', 'https://www.quantamagazine.org/updates/transformation/a-claimed-proof-of-the-riemann-hypothesis/'], ['Birch and Swinnerton-Dyer', 'https://www.quantamagazine.org/updates/transformation/openai-claims-another-millennium-prize-problem/'], ['as the prize states it', 'https://www.claymath.org/wp-content/uploads/2022/05/birchswin.pdf']],
		sources: [['Quanta on Yang–Mills', 'https://www.quantamagazine.org/ai-comes-for-quantum-field-theory-partially-solving-yang-mills-millennium-problem-20261209/'], ['DataCamp on Hodge', 'https://www.datacamp.com/blog/ai-and-the-hodge-conjecture'], ['Polymarket', 'https://polymarket.com/event/which-math-problems-will-be-solved-by-end-of-2027']]
	},
	{
		id: 'w27-openai-s1', title: 'Will OpenAI have filed publicly for an IPO by March 31?',
		detail: 'Yes if EDGAR, the SEC’s public database, has an S-1 from OpenAI dated March 31 or earlier. An S-1 is the form a company files before it goes public. The confidential draft OpenAI has already sent does not count.',
		today: 'It sent the SEC a confidential draft in June 2026. The Information reported on December 16 that executives have discussed filing publicly in late February.',
		links: [['EDGAR', 'https://www.sec.gov/edgar/search/'], ['The Information reported', 'https://finance.yahoo.com/technology/article/openai-targeting-spring-ipo-date-report-180520455.html']],
		sources: [['OpenAI', 'https://openai.com/index/openai-submits-confidential-s-1/'], ['Yahoo Finance', 'https://finance.yahoo.com/technology/article/openai-targeting-spring-ipo-date-report-180520455.html'], ['Kalshi', 'https://kalshi.com/markets/kxipoopenai']]
	},
	{
		id: 'w27-anthropic-value', title: 'What will Anthropic be worth on March 31?',
		detail: 'Anthropic’s market value when the stock market closes that day, as shown on companiesmarketcap.com. If the site does not show it, the answer is the closing share price times the number of shares outstanding in Anthropic’s latest SEC filing.',
		today: '$1.84 trillion on December 22, at $137.85 a share. Other sites count the shares differently and show up to $1.98 trillion.',
		links: [['companiesmarketcap.com', 'https://companiesmarketcap.com/anthropic/marketcap/']],
		sources: [['CompaniesMarketCap', 'https://companiesmarketcap.com/anthropic/marketcap/'], ['Motley Fool', 'https://www.fool.com/coverage/stock-market-today/2026/12/22/stock-market-today-dec-22-anthropic-falls-amid-tighter-ai-chip-export-limits/']],
		ask: { kind: 'number', min: 0.8, max: 5, log: true, before: '$', after: ' trillion' }
	},
	{
		id: 'w27-anthropic-run-rate', title: 'What will Anthropic’s revenue run rate be?',
		detail: `The latest annualized revenue that Anthropic has published, or that ${REPORTED} has reported, by March 31. If there are two figures for the same date, Anthropic’s own is used. If neither is Anthropic’s, the one reported later is used. If the figure is a range, its midpoint is used.`,
		today: '$81 billion on October 31, up $10 billion in a month. It was $47 billion in May.',
		sources: [['Q3 figures from the prospectus', 'https://guptadeepak.com/earnings/anthropic-q3-2026/'], ['24/7 Wall St.', 'https://247wallst.com/investing/2026/12/16/anthropic-just-hit-an-81-billion-run-rate-why-wall-streets-post-ipo-jitters-are-a-gift-2/'], ['Prospectus', 'https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm']],
		ask: { kind: 'number', min: 60, max: 300, log: true, before: '$', after: ' billion' }
	},
	{
		id: 'w27-openai-run-rate', title: 'What will OpenAI’s revenue run rate be?',
		detail: `The latest annualized revenue that OpenAI has published, or that ${REPORTED} has reported, by March 31. If there are two figures for the same date, OpenAI’s own is used. If neither is OpenAI’s, the one reported later is used. If the figure is a range, its midpoint is used.`,
		today: 'About $50 billion at the end of November, little changed in two months, according to the Wall Street Journal.',
		links: [['according to the Wall Street Journal', 'https://techcrunch.com/2026/12/04/openais-annualized-revenue-reportedly-hovers-at-50b/']],
		sources: [['TechCrunch', 'https://techcrunch.com/2026/12/04/openais-annualized-revenue-reportedly-hovers-at-50b/'], ['PYMNTS', 'https://www.pymnts.com/news/artificial-intelligence/2026/openai-annualized-revenue-stalls-50-billion-dollars-before-potential-ipo/']],
		ask: { kind: 'number', min: 35, max: 120, log: true, before: '$', after: ' billion' }
	},
	{
		id: 'w27-capex', title: 'How much did the four largest cloud companies spend on capex in October to December?',
		detail: 'What Microsoft, Alphabet, Amazon and Meta together paid for property and equipment, added up from the cash-flow statements they first publish for the quarter, early in 2027. Finance leases are left out.',
		today: '$129.8 billion, $165.1 billion and $201.9 billion in the first three quarters of 2026.',
		sources: [['MoverTape', 'https://movertape.com/news/big-tech-capex-free-cash-flow-q3-2026'], ['Guidance by company', 'https://www.yieldtheory.app/research/hyperscaler-ai-capex-tracker-2026']],
		ask: { kind: 'number', min: 160, max: 320, log: true, before: '$', after: ' billion' }
	}
];

export const QUESTIONS: Question[] = entries.map(({ sources: _, links: __, ...entry }) => ({ topic: 'AI', ...entry, round: 'welcome-2027', closes: '2027-01-15T23:59:00-05:00', settles: '2027-03-31', at: '2026-12-23T04:00:00-05:00' }));
/** Kept here and not in the database, where the words stay plain. */
export const SOURCES: Record<string, [string, string][]> = Object.fromEntries(entries.map(entry => [entry.id, entry.sources]));
export const LINKS: Record<string, [string, string][]> = Object.fromEntries(entries.map(entry => [entry.id, entry.links ?? []]));
