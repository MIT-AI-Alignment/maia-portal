// The handbook is four public Google Docs in one public Drive folder. The portal only links to them.

/** The public Google Drive folder that holds the four handbook docs. */
export const FOLDER_URL = 'https://drive.google.com/drive/folders/15c7aP5Nmxu6-d8lFtKQVooREAhRgom5-';

export const docUrl = (id: string) => `https://docs.google.com/document/d/${id}/edit`;

/** The handbook's four documents, each a public Google Doc. */
export const BOOKS: { id: string; title: string; about: string; doc: string }[] = [
	{ id: 'logistics', title: 'Logistics and operations', about: 'The office, card access, reimbursements, Slack and the portal', doc: '1uwaLVeoZYuz8FF6u7ZEf278lvmBSADLevm5a5UXQdpk' },
	{ id: 'programs', title: 'Programs and events', about: 'AISF, member meetings, events, projects and signing up', doc: '1V7rFV6HxKscAyxNcQkebS-oeKM7v9Zz8yvSpKKMEO3w' },
	{ id: 'roles', title: 'Roles and responsibilities', about: 'Members, organizers, facilitators and leadership', doc: '1S34-eK8pU2RRdfkINcdarnfB_wZTVMLe5U5hsd19dz0' },
	{ id: 'community', title: 'Community health', about: 'What MAIA is for and how we treat each other', doc: '1njonEc6jThBOg9mmkZzRKpIzcwA0-R9ykAiudOLZsXs' }
];

/** The link to one of the four documents, by its id. */
export const bookUrl = (id: string) => docUrl(BOOKS.find(book => book.id === id)!.doc);

/** How to book a room at the CIC on Roomzilla: "Booking a CIC room", under Office policy in Logistics and operations. */
export const ROOM_HELP = `${bookUrl('logistics')}?tab=t.qqqbo93rijpv#heading=h.mth7ruqrbpzx`;
