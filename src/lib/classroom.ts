import type { Classwork } from '../data/types';
import { GoogleError, type Http } from './google';
import { addDays, startOfDay } from './time';

/** Reads the owner's own classes, set work and hand-in state. It never sees classmates and changes nothing. */
const BASE = 'https://classroom.googleapis.com/v1/courses';

type Work = { id: string; title?: string; alternateLink?: string; maxPoints?: number; creationTime?: string; dueDate?: { year: number; month: number; day: number }; dueTime?: { hours?: number; minutes?: number } };
type Sent = { courseWorkId: string; state?: string; late?: boolean; assignedGrade?: number };

/** Classroom gives due dates and times in UTC, so 23:59 in Nairobi arrives as 20:59. */
export function dueAt(w: Pick<Work, 'dueDate' | 'dueTime'>): number | undefined {
  const d = w.dueDate;
  if (!d) return undefined;
  if (!w.dueTime) return +new Date(d.year, d.month - 1, d.day, 23, 59);
  return Date.UTC(d.year, d.month - 1, d.day, w.dueTime.hours ?? 0, w.dueTime.minutes ?? 0);
}

export async function loadClasswork(http: Http, access: string, now: Date): Promise<Classwork[]> {
  const list = async <T,>(url: string, key: string): Promise<T[]> => {
    const out: T[] = [];
    let page = '';
    for (let n = 0; n < 10; n++) {
      const res = await http(`${url}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, { headers: { authorization: `Bearer ${access}` } });
      if (res.status === 401) throw new GoogleError('Google ended this sign-in. Connect Classroom again.', true);
      if (res.status === 403) throw new GoogleError('Classroom did not allow that. Check that the Google Classroom API is on and that your school allows the app.');
      if (!res.ok) throw new GoogleError('Google Classroom could not be read just now.');
      const r = (await res.json()) as Record<string, unknown>;
      out.push(...((r[key] as T[] | undefined) ?? []));
      page = (r.nextPageToken as string | undefined) ?? '';
      if (!page) break;
    }
    return out;
  };
  const courses = await list<{ id: string; name: string }>(`${BASE}?studentId=me&courseStates=ACTIVE&pageSize=50&fields=nextPageToken,courses(id,name)`, 'courses');
  const since = +addDays(startOfDay(now), -30);
  const all = await Promise.all(courses.map(async (c): Promise<Classwork[]> => {
    const [work, sent] = await Promise.all([
      list<Work>(`${BASE}/${c.id}/courseWork?pageSize=100&fields=nextPageToken,courseWork(id,title,alternateLink,maxPoints,creationTime,dueDate,dueTime)`, 'courseWork'),
      list<Sent>(`${BASE}/${c.id}/courseWork/-/studentSubmissions?userId=me&pageSize=100&fields=nextPageToken,studentSubmissions(courseWorkId,state,late,assignedGrade)`, 'studentSubmissions'),
    ]);
    const mine = new Map(sent.map((s) => [s.courseWorkId, s]));
    return work.flatMap((w): Classwork[] => {
      const due = dueAt(w);
      // Old work is history. Work with no date stays for a month after it was set.
      if ((due ?? Date.parse(w.creationTime ?? '')) < since) return [];
      const s = mine.get(w.id);
      return [{ id: `${c.id}:${w.id}`, course: c.name, title: w.title?.trim() || 'Untitled work', due, url: w.alternateLink, done: s?.state === 'TURNED_IN' || s?.state === 'RETURNED', grade: s?.assignedGrade, points: w.maxPoints }];
    });
  }));
  return all.flat();
}
