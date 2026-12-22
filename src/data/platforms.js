// Platform / discipline of each person, keyed by the name used in the
// Developers sheet. Mirrors the allocation on the /report page
// (reportAssignments.js) so the Innings Split and the per-project data agree
// with it. Edit here when someone changes platform.
//
//   Web / Android / iOS       -> developers (Web Dev / App Dev in Innings Split)
//   Web tester / App tester   -> testers   (Support Staff)
//   Designer / DM / DB        -> support   (Support Staff)
export const DEVELOPER_PLATFORMS = {
  Amey: 'Web',
  Shubham: 'Web',
  Ayush: 'Web',
  Mala: 'Web',
  Mayur: 'Web',
  Siddharth: 'Web',
  Supriya: 'Web',
  'Vibhor Shandilya': 'Web',
  'Abhijit.Howal': 'Web',
  'Navneet Singh': 'Web',
  'Snehal Patil': 'Web',
  'Ankush Yadav': 'Android',
  'Narendra Gupta': 'Android',
  'Hardik Vora': 'Android',
  'Meet Kachhadiya': 'Android',
  'Jayesh Karale': 'Android',
  'Nitesh Kukreja': 'Android',
  'Abhijeet Gawde': 'iOS',
  'Ajinkya Sonar': 'iOS',
  'David Benjamin': 'iOS',
  'Nayan Dave': 'iOS',
  'Kiran Padhiyar': 'iOS',
  'Mihir Solanki': 'iOS',
  'Suraj R. Chavan': 'Web tester',
  'Sudhakar Bhosale': 'Web tester',
  'Akshay Balasaheb Sawant': 'App tester',
  'Sandeep Narkar': 'App tester',
  'Gaurav Velankar': 'Designer',
  'Vaibhav Surve': 'Designer',
  'Mayuri Kalokhe': 'Designer',
  'Grenville Ohol': 'Designer',
  'Daniel Colaco': 'DM',
  'Rishikesh Sharma': 'DB',
};

// Which side of the web/app divide a platform sits on (null = neither).
export function platformSide(platform) {
  if (platform === 'Web' || platform === 'Web tester') return 'web';
  if (['Android', 'iOS', 'App', 'App tester'].includes(platform)) return 'app';
  return null;
}

// Innings Split bucket for a platform.
export function platformGroup(platform) {
  if (platform === 'Web') return 'Web Dev';
  if (platform === 'Android' || platform === 'iOS' || platform === 'App') return 'App Dev';
  if (platform) return 'Support Staff';
  return null;
}
