// Who is on which project, by platform — the source for the /report page.
//
// Dates normally come from the Projects sheet in FML-Data.xlsx: EndDate is
// "our end date", GoLiveDate is the go-live date. `codes` says which Projects
// row to read per platform (defaults to `code`; DC's web and app are separate
// rows, DCW / DCA). `fallback` supplies dates only for values the workbook
// leaves as NA (projects not in the workbook yet, e.g. MSG / LSG).
//
// `group` keeps projects that share dates together in the report (no
// separator row between them); defaults to the project itself.
//
// Edit this file when the allocation changes.
const KKR_GROUP = { endDate: '2026-12-22', goLiveDate: '2026-12-28' };

export const REPORT_ROWS = [
  { project: 'DC', code: 'DCA', codes: { web: 'DCW' }, web: ['Ayush'], android: ['Ankush', 'Narendra'], ios: ['Abhijeet Gawde', 'Nayan Dave'], note: 'Only bugs pending' },
  { project: 'KC', group: 'KKR', code: 'KC', fallback: KKR_GROUP, web: [], android: ['Hardik', 'Meet'], ios: ['Kiran', 'Mihir'], note: '' },
  { project: 'RR', code: 'RR', fallback: { endDate: '2027-01-04' }, web: [], android: ['Nitesh Kukreja'], ios: ['David Benjamin'], note: '' },
  { project: 'GT', code: 'GT', codes: { web: 'GTW' }, web: ['Shubham'], android: ['Jayesh'], ios: ['Prathamesh Parteki'], note: '' },
  { project: 'KKR', group: 'KKR', code: 'KKR', fallback: KKR_GROUP, web: ['Vibhor'], android: [], ios: [], note: '' },
  { project: 'ADKR', group: 'KKR', code: 'ADKR', fallback: KKR_GROUP, web: ['Supriya', 'Mayur', 'Amey Surve'], android: [], ios: [], note: 'Only bugs pending' },
  { project: 'LAKR', group: 'KKR', code: 'LAKR', fallback: KKR_GROUP, web: ['Supriya', 'Mayur', 'Amey Surve'], android: [], ios: [], note: 'Only bugs pending' },
  { project: 'TKR', group: 'KKR', code: 'TKR', fallback: KKR_GROUP, web: ['Supriya', 'Mayur', 'Amey Surve'], android: [], ios: [], note: 'Only bugs pending' },
  { project: 'PBKS', code: 'PBKS', web: ['Navneet Singh', 'Snehal Patil'], android: [], ios: [], note: '' },
  { project: 'DSG', code: 'DSG', web: ['Snehal Patil'], android: [], ios: [], note: '' },
  { project: 'MSG', code: 'MSG', fallback: { endDate: '2026-12-04', goLiveDate: '2026-12-14' }, web: ['Amey Surve'], android: [], ios: [], note: 'Waiting for client approval' },
  { project: 'LSG', code: 'LSG', fallback: { endDate: '2027-02-03', goLiveDate: '2027-02-12' }, web: ['Amey Surve'], android: [], ios: [], note: '' },
  { project: 'FIH', code: 'FIH', fallback: { endDate: '2027-01-27' }, web: ['Amey Surve'], android: [], ios: [], note: '' },
];

// Slack handles used in the "Copy for Slack" message, keyed by the name as
// written in REPORT_ROWS (without any "(bugs)" suffix). Anyone not listed
// here is written as plain text and flagged on the Report page. Names are
// matched loosely against the workbook's ("Abhijit.Howal" ~ "Abhijit Howal",
// "Siddharth" ~ "Siddharth Nagaokar").
export const SLACK_HANDLES = {
  'David Benjamin': '@David Benjamin',
  Kiran: '@Kiran Padhiyar',
  Ankush: '@Ankush Yadav',
  Hardik: '@Hardik Vora',
  Meet: '@Meet Kachhadiya',
  Mihir: '@Mihir Solanki',
  Narendra: '@Narendra Gupta',
  Supriya: '@Supriya Ayare',
  Vibhor: '@vibhor shandilya',
  'Amey Surve': '@Amey Surve',
  Mayur: '@Mayur Kale',
  'Abhijeet Gawde': '@Abhijeet Gawde',
  Ayush: '@Ayush Shah',
  Jayesh: '@Jayesh Karale',
  'Nayan Dave': '@Nayan Dave',
  'Nitesh Kukreja': '@Nitesh Kukreja',
  'Prathamesh Parteki': '@Prathmesh Parteki',
  'Navneet Singh': '@Navneet',
  'Snehal Patil': '@Snehal Vasant Patil',
  // Not on the report, but they show up as "other assignees" in the tables.
  'Abhijit Howal': '@Abhijit Howal',
  'Siddharth Nagaokar': '@Siddharth Nagaokar',
  'Ajinkya Sonar': '@Ajinkya',
  'Mala Mehta': '@mala mehta',
  'Sudhakar Bhosale': '@Sudhakar Bhosale',
  'Suraj R. Chavan': '@Suraj R. Chavan',
  'Daniel Colaco': '@Daniel Colaco',
  'Akshay Balasaheb Sawant': '@Akshay Sawant',
  'Grenville Ohol': '@Grenville Ohol',
  'Rishikesh Sharma': '@Rishi',
};

// Added as a "cc:" line at the end of the copied Slack message.
export const SLACK_CC = ['@Roneel', '@Abhijit Howal', '@Manann Sseth', '@Daniel Colaco'];

// Platform / role of everyone who shows up as an "other assignee" in the
// Slack tables (i.e. isn't one of the developers listed per project above).
// Keyed by name, matched loosely against the workbook ("Abhijit.Howal" ~
// "Abhijit Howal", "Siddharth" ~ "Siddharth Nagaokar").
export const OTHER_PLATFORMS = {
  'Suraj R. Chavan': 'Web tester',
  'Sudhakar Bhosale': 'Web tester',
  Mala: 'Web',
  'Daniel Colaco': 'DM',
  Mayur: 'Web',
  'Ajinkya Sonar': 'iOS',
  'Akshay Balasaheb Sawant': 'App tester',
  'Narayan Satoskar': 'QA Gaming',
  'Juturu Charan Sai': 'Web Gaming',
  'David Benjamin': 'iOS',
  Siddharth: 'Web',
  'Nitesh Kukreja': 'App',
  Supriya: 'Web',
  'Abhijit Howal': 'Web',
  'Abhijeet Gawde': 'iOS',
  'Grenville Ohol': 'Designer',
  'Jigar Patel': 'QA Gaming',
  'Jayesh Karale': 'Android',
  'Saurabh Fharande': 'DM Gaming',
  'Nayan Dave': 'iOS',
  'Shreyash Patil': '.net Gaming',
  'Rishikesh Sharma': 'DB',
  'Sandeep Narkar': 'App tester',
};

// People on a platform matching this are left out of the report entirely:
// no row, and their tickets aren't counted in the project totals.
export const HIDDEN_PLATFORM = /gaming/i;

// Other assignees whose tickets in these projects should be moved to someone
// else — the Slack message adds "Reassign these tickets" beside them.
export const REASSIGN = ['Mala', 'Siddharth'];
