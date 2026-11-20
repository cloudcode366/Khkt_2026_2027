import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const root = pathToFileURL(resolve(import.meta.dirname, '../../../apps')).href + '/';
const m = await import(root + 'mobile/src/mock/seed.ts');
const w = await import(root + 'web/src/api/mock/seed.ts');
const now = Date.now();
const out = {
  defaultPassword: w.DEFAULT_PASSWORD,
  weeks: [...w.WEEKS],
  currentWeek: w.CURRENT_WEEK,
  users: w.USERS,
  classes: w.CLASSES,
  placement: { id: m.PLACEMENT_ASSESSMENT_ID, title: m.PLACEMENT_ASSESSMENT_TITLE, questionIds: m.PLACEMENT_QUESTIONS.map(q => q.id) },
  questions: [...m.PLACEMENT_QUESTIONS, ...w.QUESTIONS.filter(q => !m.PLACEMENT_QUESTIONS.some(x => x.id === q.id))],
  snapshots: w.SNAPSHOTS,
  weekProgress: w.WEEK_PROGRESS,
  attempts: w.ATTEMPTS,
  proposals: w.PROPOSALS.map(p => { const { createdAt, ...rest } = p; return { ...rest, createdDaysAgo: Math.round((now - Date.parse(createdAt)) / 86400000) }; }),
};
console.log(JSON.stringify(m.USERS) === JSON.stringify(w.USERS) ? 'users equal' : 'USERS DIFFER');
writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
