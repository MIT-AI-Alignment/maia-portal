// What a profile can say about someone's studies. Both are picked from these lists
// rather than typed, so the directory stays consistent.

/** MIT courses by number, as students name them. More than one can be chosen for a double major. */
export const COURSES: Record<string, string> = {
	'1': 'Civil and Environmental Engineering', '2': 'Mechanical Engineering', '2-A': 'Engineering (Mechanical)',
	'3': 'Materials Science and Engineering', '4': 'Architecture', '5': 'Chemistry', '5-7': 'Chemistry and Biology',
	'6-1': 'Electrical Engineering', '6-2': 'Electrical Engineering and Computer Science', '6-3': 'Computer Science and Engineering',
	'6-4': 'Artificial Intelligence and Decision Making', '6-5': 'Electrical Engineering with Computing',
	'6-7': 'Computer Science and Molecular Biology', '6-9': 'Computation and Cognition',
	'6-14': 'Computer Science, Economics and Data Science', '7': 'Biology', '8': 'Physics', '9': 'Brain and Cognitive Sciences',
	'10': 'Chemical Engineering', '10-B': 'Chemical-Biological Engineering', '11': 'Urban Studies and Planning',
	'11-6': 'Urban Science and Planning with Computer Science', '12': 'Earth, Atmospheric and Planetary Sciences',
	'14-1': 'Economics', '14-2': 'Mathematical Economics', '15-1': 'Management', '15-2': 'Business Analytics', '15-3': 'Finance',
	'16': 'Aeronautics and Astronautics', '17': 'Political Science', '18': 'Mathematics', '18-C': 'Mathematics with Computer Science',
	'20': 'Biological Engineering', '21': 'Humanities', '21A': 'Anthropology', '21G': 'Global Languages', '21H': 'History',
	'21L': 'Literature', '21M': 'Music and Theater Arts', '21W': 'Writing', '22': 'Nuclear Science and Engineering',
	'24-1': 'Philosophy', '24-2': 'Linguistics and Philosophy', 'CMS': 'Comparative Media Studies', 'STS': 'Science, Technology and Society',
	'MAS': 'Media Arts and Sciences', 'IDS': 'Data, Systems and Society', 'CSE': 'Computational Science and Engineering',
	'HST': 'Health Sciences and Technology', 'Undeclared': 'Not declared yet', 'Not MIT': 'Studying or working elsewhere'
};
export const COURSE_OPTIONS = Object.entries(COURSES).map(([code, name]) => ({ value: code, label: /^[0-9]/.test(code) ? `${code}, ${name}` : code === name ? code : `${code}, ${name}` }));

const CLASSES = [2026, 2027, 2028, 2029, 2030];
/** Degree and class year together, so neither half can be left out. */
export const YEARS = [
	...CLASSES.map(year => `Bachelor's ${year}`), ...CLASSES.map(year => `MEng ${year}`), ...CLASSES.map(year => `Master's ${year}`),
	'PhD', 'Postdoc', 'Alum', 'Staff or researcher', 'Not at MIT'
];

// Majors as people typed them ("6-4 and 18", "18 (Mathematics) + 6-4 (AI & Decision Making)", "Math and CS")
// shortened to MIT course numbers: "6-4 + 18". Text that names no course is left as it was.
const NAMED: Record<string, string> = {
	...Object.fromEntries(Object.entries(COURSES).filter(([code]) => /^\d/.test(code)).map(([code, name]) => [name.toLowerCase(), code])),
	math: '18', maths: '18', mathematics: '18', 'applied math': '18', 'applied mathematics': '18', physics: '8', eecs: '6', cs: '6-3',
	'computer science': '6-3', 'computer science and engineering': '6-3', 'computer science & engineering': '6-3',
	'ai and decision making': '6-4', 'ai & decision making': '6-4', 'ai&decision making': '6-4', 'ai + decision making': '6-4',
	'artificial intelligence & decision making': '6-4', economics: '14', econ: '14', philosophy: '24', aeroastro: '16',
	'mathematics with computer science': '18-C', 'math with cs': '18-C'
};
const known = (code: string) => Object.hasOwn(COURSES, code) || (/^\d+$/.test(code) && Number(code) >= 1 && Number(code) <= 24);

/** The MIT course numbers a major names, in the order written. */
export function majorCodes(course: string): string[] {
	const text = course.replace(/[–—]/g, '-');
	const found = [...text.matchAll(/(?<![\d.])(\d{1,2})(?:-([0-9]{1,2}|[A-C])\b|([A-C])\b)?(?![\d])/g)]
		.map(([, base, sub, letter]) => (sub || letter ? `${base}-${sub ?? letter}` : base))
		.filter(known);
	if (found.length) return [...new Set(found)];
	const whole = NAMED[text.toLowerCase().trim()];
	if (whole) return [whole];
	const parts = text.toLowerCase().split(/\s*(?:,|;|\+|\/|&(?! ?decision)|\band\b(?! decision| engineering)| or )\s*/).map(part => part.trim()).filter(Boolean);
	const named = parts.map(part => NAMED[part]);
	return parts.length && named.every(Boolean) ? [...new Set(named)] : [];
}

/** A major as the directory shows it: course numbers where they can be read ("6-4 + 18"), else the text as written. */
export const majorLabel = (course: string) => majorCodes(course).join(' + ') || course.trim();
