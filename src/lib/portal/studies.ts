// Class year and graduation year are two different facts, kept apart everywhere.
//   Class Year          undergraduates only: the class they entered MIT with, the fall they started plus four.
//                       It does not change when someone finishes early or late.
//   Expected Grad Year  the year they finish, for everyone. It changes when their plans do.
// Someone who started in fall 2025 and finishes in three years is class of 2029, graduating 2028.
// Labels, class filters and when someone could first have met MAIA go by Class Year; alum status goes by Expected Grad Year.

/** The MAIA People fields these are read from. */
export type StudyFields = { 'Degree Type'?: string; 'Class Year'?: number; 'Expected Grad Year'?: number; 'Expected Grad Term'?: string | null };

const DEGREE: Record<string, string> = { Bachelors: 'Bachelor\'s', Masters: 'Master\'s', None: '' };

/** The class an undergraduate belongs to. A record with no Class Year yet gives its graduation year. */
export const classYear = (f: StudyFields | undefined): number | undefined =>
	f?.['Degree Type'] === 'Bachelors' ? f['Class Year'] || f['Expected Grad Year'] || undefined : undefined;

/** A MAIA People record as the portal's `year` ("Bachelor's 2029", "MEng 2027", "PhD") and `gradYear` (undergraduates only). */
export function studiesOf(f: StudyFields): { year: string; gradYear: number | null } {
	const degree = DEGREE[f['Degree Type'] ?? ''] ?? f['Degree Type'] ?? '';
	if (f['Degree Type'] === 'Bachelors') return { year: [degree, classYear(f)].filter(Boolean).join(' '), gradYear: f['Expected Grad Year'] ?? null };
	return { year: degree && [degree, f['Expected Grad Year']].filter(Boolean).join(' '), gradYear: null };
}

/** Whether an undergraduate finishes in December (a fall term) rather than May. MIT gives that degree in February. */
export const gradTermOf = (f: StudyFields | undefined): 'December' | null => (f?.['Degree Type'] === 'Bachelors' && f['Expected Grad Term'] === 'December' ? 'December' : null);

/** The portal's `year` and `gradYear` as MAIA People fields, or undefined for a line that names no degree.
 * With `gradTerm` given, also whether an undergraduate finishes in December. */
export function studyFields(year: string, gradYear?: number | null, gradTerm?: 'December' | null): StudyFields | undefined {
	const [, degree, digits] = year.match(/^(Bachelor's|Master's|MEng|PhD|Postdoc)(?: (20\d\d))?$/) ?? [];
	if (!degree) return undefined;
	const type = Object.keys(DEGREE).find(key => DEGREE[key] === degree) ?? degree;
	const said = digits ? Number(digits) : undefined;
	if (type === 'Bachelors') return { 'Degree Type': type, ...(said ? { 'Class Year': said, 'Expected Grad Year': gradYear ?? said } : {}), ...(gradTerm !== undefined ? { 'Expected Grad Term': gradTerm === 'December' ? 'December' : null } : {}) };
	return { 'Degree Type': type, ...(said ? { 'Expected Grad Year': said } : {}) };
}

/** A `year` as the profile lists write it: "Bachelors 2029", from before, is "Bachelor's 2029". */
export const plainYear = (year: string) => year.replace(/^(Bachelor|Master)s\b/, "$1's");

/** The class in a portal `year`, for undergraduates: "2029" from "Bachelor's 2029". */
export const classOf = (year: string) => year.match(/^bachelor\S* (20\d\d)$/i)?.[1] ?? '';

/** The year in any portal `year`: an undergraduate's class, or the year a graduate student expects to finish. */
export const yearIn = (year: string) => year.match(/\b(20\d\d)$/)?.[1] ?? '';

/** A `year` as people read it, "Class of" for everyone: "Class of 2029", "Class of 2027 (PhD)". A degree with no year stays as it is ("PhD"). */
export const yearLabel = (year: string) => {
	if (classOf(year)) return `Class of ${classOf(year)}`;
	const degree = year.replace(/\s*\b20\d\d$/, '').trim();
	return yearIn(year) ? `Class of ${yearIn(year)}${degree ? ` (${degree})` : ''}` : year;
};

/** When someone expects to graduate: "May 2028", or "Dec 2027" for an undergraduate finishing at the end of a fall term.
 * An undergraduate's Expected Grad Year (their class when none is on file), a graduate student's year. */
export const graduates = (p: Studies) => {
	const year = classOf(p.year) ? String(p.gradYear ?? classOf(p.year)) : yearIn(p.year);
	return year && `${classOf(p.year) && p.gradTerm === 'December' ? 'Dec' : 'May'} ${year}`;
};

type Studies = { year: string; gradYear?: number | null; gradTerm?: 'December' | null };

/** Degree and class as shown on a profile, with when they graduate where it is not May of their class year. */
export const studiesLine = (p: Studies) =>
	classOf(p.year) && (p.gradTerm === 'December' || (p.gradYear && Number(classOf(p.year)) !== p.gradYear)) ? `${yearLabel(p.year)}, graduating ${graduates(p)}` : yearLabel(p.year);

/** Class and graduation together for a one-line column, the month always named: "Class of 2027 (May)",
 * "Class of 2028 (Dec 2027)", "Class of 2029 (May 2028)", "Class of 2028 (PhD, May)". A degree with no year stays as it is. */
export const classAndGraduation = (p: Studies) => {
	const when = graduates(p);
	if (!when) return yearLabel(p.year);
	const [month, year] = when.split(' ');
	const said = classOf(p.year) || yearIn(p.year);
	const term = year === said ? month : when;
	const degree = classOf(p.year) ? '' : p.year.replace(/\s*\b20\d\d$/, '').trim();
	return `Class of ${said} (${[degree, term].filter(Boolean).join(', ')})`;
};
