import { DEFAULT_SETTINGS, type Opportunity } from '../../data/types';
import { dueAt, loadClasswork } from '../classroom';
import { allows, GOOGLE_SCOPES, type Http } from '../google';
import { kindOf, titleFromAddress, titleIn, webLink } from '../links';
import { applyReminders, planReminders } from '../reminders';
import { checkSlackToken, SLACK_NEW_APP, slackChannels, slackMessages, slackText } from '../slack';

const NOW = new Date(2027, 0, 13, 10);
const server = (pick: (url: string) => unknown, status = 200) => {
  const urls: string[] = [];
  const http: Http = async (url) => (urls.push(url), { ok: status < 300, status, json: async () => pick(url) });
  return { http, urls };
};

describe('Slack', () => {
  test('only a user token is accepted', () => {
    expect(checkSlackToken(' xoxp-1-2-abc \n')).toBe('xoxp-1-2-abc');
    expect(() => checkSlackToken('xoxb-1-2-abc')).toThrow(/bot token/);
    expect(() => checkSlackToken('hello')).toThrow(/xoxp-/);
  });
  test('the app it creates can only read, and not direct messages', () => {
    const m = JSON.parse(decodeURIComponent(SLACK_NEW_APP.split('manifest_json=')[1]!)) as { oauth_config: { scopes: { user: string[]; bot?: string[] } } };
    expect(m.oauth_config.scopes.bot).toBeUndefined();
    expect(m.oauth_config.scopes.user.every((s) => /:(read|history)$/.test(s) && !/^m?p?im:/.test(s))).toBe(true);
  });
  test('markup becomes plain words', () => {
    expect(slackText('Hi <@U1> and <@U9>, see <https://a.co/x|the form> in <#C1|general> <!channel> &amp; *soon* &lt;3', { U1: 'Amina' })).toBe('Hi @Amina and @someone, see the form in #general @channel & soon <3');
    expect(slackText('<https://a.co/x>', {})).toBe('https://a.co/x');
  });
  test('channels are read page by page', async () => {
    const { http, urls } = server((u) => (u.includes('cursor=n2') ? { ok: true, channels: [{ id: 'C1', name: 'a' }] } : { ok: true, channels: [{ id: 'C2', name: 'b' }], response_metadata: { next_cursor: 'n2' } }));
    expect((await slackChannels(http, 't')).map((c) => c.name)).toEqual(['a', 'b']);
    expect(urls).toHaveLength(2);
  });
  test('messages carry names, links and mentions, and joins are left out', async () => {
    const ts = `${+NOW / 1000 - 60}.000200`;
    const { http, urls } = server((u) => {
      if (u.includes('users.info')) return { ok: true, user: { name: 'amina', profile: { display_name: 'Amina' } } };
      if (u.includes('channel=GONE')) return { ok: false, error: 'channel_not_found' };
      return { ok: true, messages: [{ ts, user: 'U1', text: 'Hello <@ME>', reply_count: 2 }, { ts: '1.1', subtype: 'channel_join', user: 'U2', text: 'joined' }] };
    });
    const r = await slackMessages(http, 't', { channels: [{ id: 'C1', name: 'club' }, { id: 'GONE', name: 'old' }], url: 'https://team.slack.com/', userId: 'ME', names: { ME: 'Me' } }, NOW);
    expect(r.messages).toEqual([expect.objectContaining({ author: 'Amina', text: 'Hello @Me', mention: true, replies: 2, url: `https://team.slack.com/archives/C1/p${ts.replace('.', '')}` })]);
    expect(r.missed).toEqual(['old']);
    // Only the unknown person is looked up.
    expect(urls.filter((u) => u.includes('users.info'))).toHaveLength(1);
  });
  test('an ended sign-in is explained', () => expect(slackChannels(server(() => ({ ok: false, error: 'token_revoked' })).http, 't')).rejects.toThrow(/Connect again/));
});

describe('Google Classroom', () => {
  test('due times arrive in UTC', () => {
    expect(dueAt({ dueDate: { year: 2027, month: 1, day: 20 }, dueTime: { hours: 20, minutes: 59 } })).toBe(Date.UTC(2027, 0, 20, 20, 59));
    expect(dueAt({ dueDate: { year: 2027, month: 1, day: 20 }, dueTime: {} })).toBe(Date.UTC(2027, 0, 20));
    expect(dueAt({})).toBeUndefined();
  });
  test('joins work to what was handed in, and drops old work', async () => {
    const { http } = server((u) => {
      if (u.includes('studentSubmissions?')) return { studentSubmissions: [{ courseWorkId: '2', state: 'TURNED_IN' }] };
      if (u.includes('/courseWork?')) return { courseWork: [{ id: '1', title: 'Essay', dueDate: { year: 2027, month: 1, day: 20 } }, { id: '2', title: 'Quiz', dueDate: { year: 2027, month: 1, day: 10 } }, { id: '3', title: 'Ancient', dueDate: { year: 2026, month: 3, day: 1 } }, { id: '4', title: 'Undated', creationTime: '2027-01-05T00:00:00Z' }] };
      return { courses: [{ id: 'c', name: 'History' }] };
    });
    expect((await loadClasswork(http, 'a', NOW)).map((w) => [w.title, w.course, w.done])).toEqual([['Essay', 'History', false], ['Quiz', 'History', true], ['Undated', 'History', false]]);
  });
  test('an ended sign-in and a refused school are different problems', async () => {
    await expect(loadClasswork(server(() => ({}), 401).http, 'a', NOW)).rejects.toMatchObject({ signIn: true });
    await expect(loadClasswork(server(() => ({}), 403).http, 'a', NOW)).rejects.toThrow(/school/);
  });
  test('the older name for the coursework permission counts', () => {
    expect(allows([GOOGLE_SCOPES.courses, 'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly'], [GOOGLE_SCOPES.courses, GOOGLE_SCOPES.coursework])).toBe(true);
    expect(allows([GOOGLE_SCOPES.courses], [GOOGLE_SCOPES.coursework])).toBe(false);
  });
});

describe('opportunity links', () => {
  test('addresses are found inside shared text, and nothing else is a link', () => {
    expect(webLink('Apply here: https://jobs.example.com/a?id=1.')).toBe('https://jobs.example.com/a?id=1');
    expect(webLink('example.com/role')).toBe('https://example.com/role');
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'intern role', 'me@example.com', '']) expect(webLink(bad)).toBeNull();
  });
  test('titles come from the page, or from the address when the page will not say', () => {
    expect(titleIn('<title>\n Data &amp; AI intern </title>')).toBe('Data & AI intern');
    expect(titleIn('<meta property="og:title" content="It\'s open"><title>x</title>')).toBe("It's open");
    expect(titleIn('<title>Just a moment...</title>')).toBeNull();
    expect(titleFromAddress('https://www.example.com/jobs/graduate-software-engineer?x=1')).toBe('Graduate software engineer');
    expect(titleFromAddress('https://www.example.com/%E0%A4%A')).toBe('example.com');
    expect(titleFromAddress('https://www.example.com/')).toBe('example.com');
    expect([kindOf('Climate hackathon'), kindOf('Summer internship'), kindOf('Analyst')]).toEqual(['hackathon', 'internship', 'job']);
  });
});

describe('apply before the day ends', () => {
  const o = (p: Partial<Opportunity>): Opportunity => ({ id: 'o', title: 'Secret Bank role', org: '', kind: 'job', stage: 'saved', deadline: '2027-01-13', link: '', notes: '', createdAt: 0, ...p });
  const at = (list: Opportunity[], now = NOW) => applyReminders(list, { first: 18, last: 21 }, now).map((r) => ('at' in r ? [r.at.getDate(), r.at.getHours(), r.at.getMinutes()] : []));
  test('nudges twice on the day, for what is still unsent', () => {
    expect(at([o({}), o({ id: 'b' }), o({ id: 'c', stage: 'applied' }), o({ id: 'd', deadline: '2027-01-12' }), o({ id: 'e', deadline: undefined })])).toEqual([[13, 18, 0], [13, 21, 0]]);
    expect(at([o({ stage: 'applied' })])).toEqual([]);
  });
  test('late additions still get one nudge before midnight', () => {
    expect(at([o({})], new Date(2027, 0, 13, 19))).toEqual([[13, 21, 0]]);
    expect(at([o({})], new Date(2027, 0, 13, 22))).toEqual([[13, 22, 30]]);
    expect(at([o({})], new Date(2027, 0, 13, 23, 45))).toEqual([]);
  });
  test('the lock screen never names the opportunity, and the switch turns it off', () => {
    const plan = (apply: boolean) => planReminders({ ...DEFAULT_SETTINGS, reminders: { ...DEFAULT_SETTINGS.reminders, apply } }, undefined, NOW, [o({})]).filter((r) => r.id.startsWith('apply'));
    expect(JSON.stringify(plan(true))).not.toContain('Bank');
    expect(plan(true)).toHaveLength(2);
    expect(plan(false)).toEqual([]);
  });
});
