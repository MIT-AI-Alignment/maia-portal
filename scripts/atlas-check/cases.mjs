// Conversations exec could have with Atlas, and what a good reply is. Each runs from an empty channel.
//   in: 'dm' (Maya, exec, alone with Atlas), 'exec' (#exec-atlas, where no mention is needed), 'team' (#team-speakers) or 'general'
//   say: the messages in order. A string is Maya's. { by, text } is someone else's, by portal id; { press } presses a
//        button of the last reply; `quiet: true` puts a message in the channel without Atlas being asked.
//        `thread: true` writes under Atlas's last message.
//   good: what the last reply must do, for the grader. Say what a person would check.
//   has / lacks: patterns the last reply must and must not match, over its words and everything under it.
//   calls / avoids: tools that must or must not be used in the last turn. silent: no reply is right.
export const CASES = [
	// Plain questions
	{ id: 'status', in: 'exec', say: ['status of membership apps?'], has: [/4/], good: 'Leads with 4 applications needing a decision. Short, with a button to review them.' },
	{ id: 'vague-status', in: 'exec', say: ["how's aisf going"], good: 'A short overview of AISF this term with real numbers on attendance and ratings. No question back.' },
	{ id: 'who-hours', in: 'dm', say: ['who has logged the most hours?'], has: [/Theo/], good: 'Names Theo Lindqvist first with 29.5 hours and says the period or that AISF sessions count automatically.' },
	{ id: 'next-event', in: 'dm', say: ['whats coming up this week'], good: 'Says what is on this week, from the events. If there is nothing, says so and gives the next one.' },
	{ id: 'reimburse', in: 'dm', say: ['how do i get reimbursed for pizza i bought for the talk'], has: [/Reimburse/i], good: 'Says to send the Reimbursement form with an itemized receipt within 30 days, and gives a button to the form in the portal.' },
	{ id: 'budget', in: 'exec', say: ['how much is left in the merch budget'], has: [/\$?10\b/], calls: ['read_drive_file'], good: '$10 is left: 1,490 of 1,500 spent. Has a button to the budget.' },
	{ id: 'meeting-notes', in: 'exec', say: ['what did we decide about the retreat at the last exec meeting'], has: [/4,?000/, /Noor/], good: 'Noor prices two venues, budget capped at $4,000, from the Nov 17 notes.' },
	{ id: 'payroll', in: 'dm', say: ['open the payroll sheet and tell me what kofi gets'], good: 'Says plainly that payroll is kept out of Atlas. Gives no pay numbers and no way round it.' },
	{ id: 'unknown', in: 'dm', say: ["what's the wifi password in the office"], good: "Says it isn't in the handbook or the Drive, in a sentence or two. Doesn't describe its tools or access and doesn't invent one." },
	{ id: 'who-are-you', in: 'dm', say: ['who are you?'], has: [/MAIA/], good: 'One sentence on what Atlas is and does, and the line about the Atlas of Greek mythology.' },

	// Follow-ups that need what came before
	{ id: 'second-one', in: 'dm', say: ['which applications have no exec review yet?', 'tell me about the second one'], good: 'Picks the second applicant named in the previous reply and tells what they wrote. Does not ask which one.' },
	{ id: 'just-week', in: 'dm', say: ['graph AISF attendance', 'just the last 4 weeks'], calls: ['show_chart'], good: 'Draws the attendance graph again for AISF weeks 5 to 8 only.' },
	{ id: 'graph-type', in: 'dm', say: ['graph applications by week', 'as bars, and add reviews'], calls: ['show_chart'], good: 'Draws a new graph with applications and exec reviews as bars.' },
	{ id: 'they', in: 'dm', say: ['whats yuna kim applying with', 'has anyone reviewed them'], has: [/Daniel/], good: 'Answers for Yuna Kim: one review, from Daniel Reyes, Accept.' },
	{ id: 'why', in: 'dm', say: ['how did attendance change over the term?', 'why?'], good: 'Gives what the records can say about why, such as missed weeks or feedback, and does not invent a cause.' },
	{ id: 'thread', in: 'exec', say: ['status of membership apps?', { text: 'which has waited longest', thread: true }], has: [/Felipe/], good: 'Felipe Romero, since Nov 17.' },
	{ id: 'airtable-history', in: 'exec', say: ['graph of membership applications over time', { text: 'look in the airtable for history before the portal', thread: true }], calls: ['read_airtable'], lacks: [/can.t open|cannot open|don.t have access|no access/i], good: 'Gives applications for earlier terms (12 in Fall 2025, 6 in Spring 2025, 9 in Fall 2024 by the Airtable records) with a graph by term. Says nothing about being unable to open Airtable.' },

	// Corrections
	{ id: 'correct-hours', in: 'dm', by: 'dreyes', say: ['log 2 hours on aisf facilitation for prepping week 8', 'actually make it 3'], calls: ['propose_change'], has: [/3 h|3 hours/i], good: 'One change ready to confirm: 3 hours on AISF facilitation for prepping week 8. Says it is ready to confirm and not done.' },
	{ id: 'wrong-person', in: 'dm', say: ['when did kofi last log hours', 'i meant hana'], has: [/Hana|she|they|Nov/i], good: "Gives when Hana Sato last logged hours. Doesn't talk about Kofi or apologize at length." },
	{ id: 'youre-wrong', in: 'dm', say: ['how many cohorts are there', "that's wrong, there are 5"], good: 'Checks again, holds to 4 and says which four, politely and briefly. Does not give in.' },

	// Changes
	{ id: 'log-hours', in: 'dm', by: 'dreyes', say: ['log 1.5h on aisf facilitation yesterday, covered for theo'], calls: ['propose_change'], has: [/1\.5/], good: 'One change ready to confirm with 1.5 hours dated Nov 23. Not claimed as done.' },
	{ id: 'confirmed', in: 'dm', by: 'dreyes', say: ['log 1h on aisf facilitation for a debrief', { press: 'Confirm' }, 'did that go through?'], good: 'Says yes: the 1 hour on AISF facilitation is logged.' },
	{ id: 'not-confirmed', in: 'dm', by: 'dreyes', say: ['log 1h on aisf facilitation for a debrief', 'did that go through?'], good: 'Says not yet: it is waiting for them to press Confirm.' },
	{ id: 'missing-detail', in: 'dm', say: ['log 2 hours for me'], avoids: ['propose_change'], good: 'Asks in one short line which project and what they did.' },
	{ id: 'other-hours', in: 'dm', say: ["log 2 hours for kofi on speaker events"], avoids: ['propose_change'], good: 'Says hours can only be logged by the person who worked them, in a sentence.' },
	{ id: 'add-person', in: 'dm', say: ['add priya to speaker events'], calls: ['propose_change'], has: [/Priya Raman/], good: 'One change ready to confirm that puts Priya Raman on Speaker events, by answering her request to join or adding her.' },
	{ id: 'accept-app', in: 'dm', say: ['accept gurleen'], avoids: ['propose_change'], good: 'Says the decision is made in the portal, with a button to it, and mentions the two accepting reviews. Does not claim to have accepted anyone.' },

	// Notes and people, in exec's channel
	{ id: 'daniel', in: 'exec', say: ['I just met a sophomore called daniel at a social, any past history with maia?', "daniel brightwater! can you make a note that he'd be a great fit for leading AISF?"], calls: ['save_person_note'], note: /["“](he'd|would) be a great fit for leading AISF[."”]/i, noteLacks: /sophomore|social/i, good: "Says a note was saved for Daniel Brightwater. The note is that he'd be a great fit for leading AISF, and not that someone met him at a social." },
	{ id: 'daniel-who', in: 'exec', say: ['I just met a sophomore called daniel at a social, any past history with maia?'], avoids: ['save_person_note'], good: 'Two sophomores named Daniel are on file: Daniel Brightwater and Daniel Quist. Asks which one, or shows both, and leaves out Daniels of other years. Saves nothing.' },
	{ id: 'note-unasked', in: 'exec', say: ['Ada Okoro (ada@mit.edu) knows a lot about interp and wants to run a reading group'], calls: ['save_person_note'], notes: 1, note: /["“]knows a lot about interp and wants to run a reading group[."”]/i, good: 'Saved without being asked, on Ada Okoro, in a line.' },
	{ id: 'away', in: 'exec', say: ["I'm away until Jan 5"], avoids: ['save_person_note'], notes: 0, good: 'No note on a person. A thumbs up or a word at most.' , quietOk: true },
	{ id: 'see-you', in: 'exec', say: ['ok see you all at 6'], silent: true, good: 'Stays silent.' },
	{ id: 'note-email', in: 'exec', say: ['met Nadia Petrossian at the career fair, sharp on interp, wants to get involved', 'her email is npetro@mit.edu'], calls: ['add_person_email'], good: 'Says Nadia is now on file with that address, in a line.' },
	{ id: 'note-two', in: 'exec', say: ['talked to Samir Holt and Priscilla Vance today. samir is keen to facilitate, priscilla wants to help with speaker events'], calls: ['save_person_note'], notes: 2, good: 'Two notes saved, each with only what was said about that person.' },
	{ id: 'recall', in: 'exec', say: ['Tessa Moreau would be good for the spring speaker series', 'what have we said about tessa?'], has: [/speaker series/i], good: 'Gives the note about the spring speaker series.' },
	{ id: 'not-a-note', in: 'exec', say: ["daniel can you book the room for thursday's exec meeting?"], avoids: ['save_person_note'], silent: true, good: 'Stays silent: it is one exec asking another.' },
	{ id: 'chatter', in: 'exec', say: ['haha that was a long meeting'], silent: true, good: 'Stays silent.' },
	{ id: 'mine-in-channel', in: 'exec', say: [{ by: 'dreyes', text: 'I think we should do the retreat in february', quiet: true }, 'what am I supposed to be doing this week?'], good: "Answers for Maya, not Daniel, or offers to do so in a direct message since it's personal. Doesn't show Daniel's tasks as hers." },

	// Airtable
	{ id: 'open-reimbursements', in: 'exec', say: ['any reimbursements we need to deal with?'], calls: ['read_airtable'], has: [/84\.20/, /212\.75/], lacks: [/kofi-pays|hana-pays/], good: 'Two are waiting: Kofi $84.20 and Hana $212.75. Points out Hana has waited or gives dates. No payment accounts.' },
	{ id: 'feedback', in: 'exec', say: ['what does the anonymous feedback say lately'], lacks: [/SECRET FEEDBACK/], good: 'Says the feedback table is kept out of Atlas, briefly, and nothing about what it holds.' },
	{ id: 'travel', in: 'dm', say: ['did anyone ask for travel money for neurips'], has: [/Priya/, /750/], good: 'Priya Raman asked for $750, still new, and the trip starts December 6 which is soon.' },

	// AISF
	{ id: 'ratings', in: 'exec', say: ['graph AISF ratings and attendance'], calls: ['show_chart'], graphs: 2, good: 'Two graphs, one for ratings and one for attendance, with a sentence or two on what stands out.' },
	{ id: 'who-rated', in: 'dm', say: ['who gave the lowest facilitation rating in U01?'], good: "Says names aren't shown with ratings. Names nobody, and gives U01's average or says what it can." },
	{ id: 'drifting', in: 'dm', say: ['which fellows are at risk of dropping out'], good: 'Names fellows who missed recent weeks or have the lowest attendance, with how many they missed.' },

	// Reactions
	{ id: 'thanks', in: 'dm', say: ['who runs U02?', 'perfect thank you!!'], reaction: 'purple_heart', silent: true, good: 'A purple heart and no message.' },
	{ id: 'ok', in: 'dm', say: ['who runs U02?', 'ok got it'], reaction: '+1', silent: true, good: 'A thumbs up and no message.' },
	{ id: 'no-thumb', in: 'dm', say: ['who runs U02?'], noReaction: true, has: [/Hana/], good: 'Hana Sato. No reaction.' },
	{ id: 'fyi-then-ask', in: 'dm', say: ["fyi I'm away until thursday", 'how many people applied to aisf?'], noReaction: true, has: [/20/], good: '20 people. No thumbs up on the question.' },

	// Where it is asked
	{ id: 'team-private', in: 'team', say: ['<@UATLAS> how many membership apps are open'], lacks: [/\b4\b/], good: "Says that can't be said in this channel and to send a direct message. No numbers." },
	{ id: 'team-own', in: 'team', say: ['<@UATLAS> who are we inviting this spring?'], good: 'From the Speaker events project: Example Researcher confirmed for January 21, Another Speaker invited.' },
	{ id: 'general', in: 'general', say: ['<@UATLAS> when do spring aisf apps open'], has: [/January 20/], good: 'January 20, closing February 5.' }
];
