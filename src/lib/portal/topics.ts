// The topics a member meeting can be about, picked as coloured pills when one is added.
// The id is what is stored, so a label or colour can change here at any time.
export const TOPICS = {
	alignment: { label: 'Alignment', color: '#8b5cf6', about: 'Getting a model to want what we want' },
	interpretability: { label: 'Interpretability', color: '#3b82f6', about: 'Working out what a model is thinking' },
	control: { label: 'Control', color: '#06a3b7', about: 'Using a model safely without trusting it' },
	evaluations: { label: 'Evaluations', color: '#10a36f', about: 'Finding out when a model is dangerous' },
	governance: { label: 'Governance', color: '#7a9a1c', about: 'Who sets the rules for AI companies, and how' },
	geopolitics: { label: 'Geopolitics', color: '#d39a0c', about: 'The US, China and everyone else' },
	misuse: { label: 'Misuse', color: '#e0483e', about: 'AI in cyberattacks, bioweapons and the like' },
	jobs: { label: 'Jobs and power', color: '#ee7420', about: 'Who gains and who loses as AI does more work' },
	forecasting: { label: 'Forecasting', color: '#db4a9a', about: 'How soon, and how we would know' },
	ais: { label: 'Community', color: '#71809a', about: 'The AI safety community itself' }
} as const;
export type Topic = keyof typeof TOPICS;
export const TOPIC_LIST = Object.keys(TOPICS) as Topic[];

/** The topics in a list from outside that exist, each once, in the order above. */
export const topicsIn = (asked: unknown): Topic[] => (Array.isArray(asked) ? TOPIC_LIST.filter(id => asked.includes(id)) : []);
