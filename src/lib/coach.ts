import type { Progress } from './agenda';
import { dayDiff } from './time';

export type CoachView = { title: string; line: string; question: string };

const QUESTIONS = {
  morning: ['What would make today feel well spent?', 'Which one thing, done early, makes the rest lighter?', 'Where do you want your best hour to go?', 'What are you looking forward to?'],
  midday: ['What has your attention right now, and does it deserve it?', 'What can you let go of this afternoon?', 'Who could you ask for help today?', 'What is the next small step?'],
  evening: ['What went better than you expected?', 'What did you learn about yourself today?', 'What will you leave for tomorrow without guilt?', 'Who made today easier?'],
};

/** Words for the coach card, chosen from the time of day and how the ring is going. Works offline. */
export function coach(today: Progress, week: Progress, overdue: number, now: Date): CoachView {
  const h = now.getHours();
  const part = h < 12 ? 'morning' : h < 17 ? 'midday' : 'evening';
  const n = Math.abs(dayDiff(new Date(2026, 0, 1), now));
  const question = QUESTIONS[part][n % QUESTIONS[part].length]!;
  const left = today.total - today.done;
  const things = `${left} ${left === 1 ? 'thing' : 'things'}`;
  if (today.total === 0) return { title: part === 'evening' ? 'A quiet page' : 'Nothing planned yet', line: part === 'evening' ? 'Nothing was on the list today, and that can be the point. Is there one thing to set up for tomorrow?' : 'Pick one thing that matters and give it a time. The rest can wait.', question };
  if (left === 0) return { title: 'All of it, done', line: 'Everything you planned today is finished. Close the planner and enjoy the evening you earned.', question };
  if (part === 'morning') return { title: 'Start gently', line: `You have ${things} on today's list. Begin with the one you would most like to stop thinking about.${overdue ? ` ${overdue} from earlier ${overdue === 1 ? 'is' : 'are'} waiting too. Move ${overdue === 1 ? 'it' : 'them'} or let ${overdue === 1 ? 'it' : 'them'} go.` : ''}`, question };
  if (today.pct >= 50) return { title: 'More than halfway', line: `${today.done} of ${today.total} done, ${things} to go. ${part === 'evening' ? 'If you stop here, it was still a good day.' : 'Keep this rhythm and take a real break in between.'}`, question };
  if (part === 'midday') return { title: 'There is still time', line: `${today.done} of ${today.total} done so far. Choose the one that matters most and give it 25 minutes.`, question };
  return { title: 'Be kind about it', line: `${things} did not happen today. ${week.pct >= 50 ? `You are still ${week.pct}% through the week.` : 'Pick one for tomorrow morning and move the others to a day that has room.'}`, question };
}
