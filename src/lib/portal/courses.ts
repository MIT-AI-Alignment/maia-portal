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
