// What a profile can say about someone's studies. Both are picked from these lists
// rather than typed, so the directory stays consistent.

/** MIT courses by number, as students name them. More than one can be chosen for a double major. */
export const COURSES: Record<string, string> = {
	'1': 'Civil and Environmental Engineering', '2': 'Mechanical Engineering', '2-A': 'Engineering (Mechanical)',
	'3': 'Materials Science and Engineering', '4': 'Architecture', '5': 'Chemistry', '5-7': 'Chemistry and Biology',
	'6': 'Electrical Engineering and Computer Science', '6-1': 'Electrical Engineering', '6-2': 'Electrical Engineering and Computer Science', '6-3': 'Computer Science and Engineering',
	'6-4': 'Artificial Intelligence and Decision Making', '6-5': 'Electrical Engineering with Computing',
	'6-7': 'Computer Science and Molecular Biology', '6-9': 'Computation and Cognition',
	'6-14': 'Computer Science, Economics and Data Science', '7': 'Biology', '8': 'Physics', '9': 'Brain and Cognitive Sciences',
	'10': 'Chemical Engineering', '10-B': 'Chemical-Biological Engineering', '11': 'Urban Studies and Planning',
	'11-6': 'Urban Science and Planning with Computer Science', '12': 'Earth, Atmospheric and Planetary Sciences',
	'14': 'Economics', '14-1': 'Economics', '14-2': 'Mathematical Economics', '15': 'Management', '15-1': 'Management', '15-2': 'Business Analytics', '15-3': 'Finance',
	'16': 'Aeronautics and Astronautics', '17': 'Political Science', '18': 'Mathematics', '18-C': 'Mathematics with Computer Science',
	'20': 'Biological Engineering', '21': 'Humanities', '21A': 'Anthropology', '21G': 'Global Languages', '21H': 'History',
	'21L': 'Literature', '21M': 'Music and Theater Arts', '21W': 'Writing', '22': 'Nuclear Science and Engineering',
	'24': 'Linguistics and Philosophy', '24-1': 'Philosophy', '24-2': 'Linguistics and Philosophy', 'CMS': 'Comparative Media Studies', 'STS': 'Science, Technology and Society',
	'MAS': 'Media Arts and Sciences', 'IDS': 'Data, Systems and Society', 'CSE': 'Computational Science and Engineering',
	'HST': 'Health Sciences and Technology', 'Undecided': 'Undecided', 'Undeclared': 'Undecided', 'Not MIT': 'Studying or working elsewhere'
};
const order = new Intl.Collator('en', { numeric: true });
/** What someone picks from, Undecided first and then by number. Undeclared is its older name: still read where it is on file, and shown as Undecided. */
export const COURSE_OPTIONS = [['Undecided', 'Undecided'], ...Object.entries(COURSES).filter(([code]) => !['Undecided', 'Undeclared'].includes(code)).sort(([a], [b]) => order.compare(a, b))].map(([code, name]) => ({ value: code, label: /^[0-9]/.test(code) ? `${code}, ${name}` : code === name ? code : `${code}, ${name}` }));
/** Undecided stands alone: picking it clears the majors, and picking a major clears it, or whatever was written in before there was a list. The latest pick is last. */
export const settleMajors = (codes: string[]) => (codes.length < 2 ? codes : codes.at(-1) === 'Undecided' ? ['Undecided'] : codes.filter(code => code !== 'Undecided' && Object.hasOwn(COURSES, code)));

const CLASSES = [2026, 2027, 2028, 2029, 2030];
/** Degree and class year together, so neither half can be left out. */
export const YEARS = [
	...CLASSES.map(year => `Bachelor's ${year}`), ...CLASSES.map(year => `MEng ${year}`), ...CLASSES.map(year => `Master's ${year}`),
	'PhD', 'Postdoc', 'Alum', 'Staff or researcher', 'Not at MIT'
];

// Majors as people typed them ("6-4 and 18", "18 (Mathematics) + 6-4 (AI & Decision Making)", "Math and CS", "math/compbio")
// shortened to MIT course numbers: "6-4 + 18". Text that names no course is left as it was.
const NAMED: Record<string, string> = {
	...Object.fromEntries(Object.entries(COURSES).filter(([code]) => /^\d/.test(code)).map(([code, name]) => [name.toLowerCase(), code])),
	math: '18', maths: '18', mathematics: '18', 'applied math': '18', 'applied mathematics': '18', 'pure math': '18', 'pure mathematics': '18',
	'math with cs': '18-C', 'math with computer science': '18-C', 'mathematics with computer science': '18-C',
	physics: '8', eecs: '6', 'electrical engineering and computer science': '6-2', ee: '6-1', 'electrical engineering': '6-1',
	cs: '6-3', 'computer science': '6-3', 'computer science and engineering': '6-3', 'computer science & engineering': '6-3', 'cse': '6-3',
	ai: '6-4', 'ai and decision making': '6-4', 'ai & decision making': '6-4', 'ai&decision making': '6-4', 'ai + decision making': '6-4',
	'artificial intelligence': '6-4', 'artificial intelligence and decision making': '6-4', 'artificial intelligence & decision making': '6-4', aidm: '6-4',
	compbio: '6-7', 'comp bio': '6-7', 'computational biology': '6-7', 'cs and bio': '6-7', 'cs bio': '6-7', 'cs and molecular biology': '6-7',
	'computation and cognition': '6-9', 'comp cog': '6-9', compcog: '6-9', 'computation & cognition': '6-9',
	'cs econ data science': '6-14', 'cs, economics and data science': '6-14',
	bio: '7', biology: '7', chem: '5', chemistry: '5', 'chem bio': '5-7', 'chemistry and biology': '5-7',
	neuro: '9', neuroscience: '9', bcs: '9', 'brain and cognitive sciences': '9', 'brain & cognitive sciences': '9', 'cognitive science': '9', 'cog sci': '9',
	meche: '2', 'mech e': '2', 'mechanical engineering': '2', mecheng: '2', 'course 2': '2',
	'materials science': '3', dmse: '3', 'materials science and engineering': '3', architecture: '4', arch: '4',
	'chemical engineering': '10', cheme: '10', 'chem e': '10', 'biological engineering': '20', 'bio eng': '20', bioe: '20', be: '20',
	'aero astro': '16', aeroastro: '16', 'aero/astro': '16', aerospace: '16', 'aerospace engineering': '16', 'aeronautics and astronautics': '16',
	economics: '14', econ: '14', 'mathematical economics': '14-2', finance: '15-3', 'business analytics': '15-2', management: '15-1', sloan: '15',
	'political science': '17', 'poli sci': '17', polisci: '17', philosophy: '24', linguistics: '24', 'linguistics and philosophy': '24-2',
	'civil engineering': '1', 'environmental engineering': '1', 'nuclear engineering': '22', 'nuclear science and engineering': '22', 'urban studies': '11', 'urban planning': '11',
	'earth atmospheric and planetary sciences': '12', eaps: '12', history: '21H', literature: '21L', music: '21M', writing: '21W', anthropology: '21A',
	undeclared: 'Undecided', undecided: 'Undecided'
};
const known = (code: string) => Object.hasOwn(COURSES, code) || (/^\d+$/.test(code) && Number(code) >= 1 && Number(code) <= 24);
const CODE = /(?<![\d.])(\d{1,2})(?:-([0-9]{1,2}|[A-Ca-c])\b|([A-Ca-c])\b)?(?![\d])/g;
const codesIn = (text: string) => [...text.matchAll(CODE)].map(([, base, sub, letter]) => (sub || letter ? `${base}-${(sub ?? letter).toUpperCase()}` : base)).filter(known);
const named = (part: string) => NAMED[part] ?? NAMED[part.replace(/^(?:course|major in|minor in|majoring in|double major in|double major)\s+/, '').replace(/[.()]/g, '').replace(/\s+/g, ' ').trim()];

/** The MIT course numbers a major names, in the order written. */
export function majorCodes(course: string): string[] {
	// Codes from the list, as the picker ("6-4, 18") and MAIA People ("6-4 + 18") write them.
	const listed = course.split(/\s*[,+]\s*/).filter(Boolean);
	if (listed.length && listed.every(code => Object.hasOwn(COURSES, code))) return [...new Set(listed.map(code => (code === 'Undeclared' ? 'Undecided' : code)))];
	const text = course.replace(/[–—]/g, '-').replace(/\s*\([^)]*\)/g, m => (codesIn(m).length ? ` ${m.replace(/[()]/g, '')}` : ''));
	const whole = named(text.toLowerCase().trim());
	if (whole) return [whole];
	// Each part is either a course number or a course's name; a part that is neither leaves the text as written.
	const parts = text.toLowerCase().split(/\s*(?:,|;|\+|\/|&(?! ?decision| ?cognitive)|\band\b(?! decision| engineering| cognitive| cognition| molecular| biology\b| planetary| philosophy| computer science)|\bwith\b(?! cs| computer)| or |\bminor\b.*$)\s*/).map(part => part.trim()).filter(Boolean);
	const found = parts.map(part => named(part) ?? (codesIn(part)[0] ? codesIn(part) : null));
	if (parts.length && found.every(Boolean)) return [...new Set(found.flat() as string[])];
	return [...new Set(codesIn(text))];
}

/** A major as the directory shows it: course numbers where they can be read ("6-4 + 18"), else the text as written. */
export const majorLabel = (course: string) => majorCodes(course).join(' + ') || course.trim();

/** A major on file as selections in the picker. What names nothing on the list is one selection as it was written, so it is kept until another is picked. */
export const picksFrom = (course: string): string[] => {
	const codes = majorCodes(course).filter(code => Object.hasOwn(COURSES, code));
	return codes.length ? codes : course.trim() ? [course] : [];
};
/** The picker's options for someone with these picks: the list, and their own written major when it isn't on it. */
export const optionsWith = (picks: string[]) => [...picks.filter(pick => !Object.hasOwn(COURSES, pick)).map(pick => ({ value: pick, label: pick })), ...COURSE_OPTIONS];
