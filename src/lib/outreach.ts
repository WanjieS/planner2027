/** LinkedIn intro notes and post prompts that work offline, with no AI key and nothing leaving the phone. */
export type IntroInput = { name: string; role: string; industry: string; interest: string; me: string };

/** LinkedIn cuts connection notes at 200 characters on free accounts. */
export const NOTE_LIMIT = 200;

const TEMPLATES: ((i: IntroInput) => string)[] = [
  (i) => `Hi ${i.name}, your work${i.role && ` as ${an(i.role)}`} caught my eye. I'm learning about ${i.interest || i.industry || 'your field'} and would love to follow what you're building.`,
  (i) => `Hello ${i.name}! I'm a student exploring ${i.industry || 'tech'}${i.interest && `, especially ${i.interest}`}. I'd be glad to connect and learn from your posts.`,
  (i) => `Hi ${i.name}, we seem to share an interest in ${i.interest || i.industry || 'technology'}. What drew you to it? I'd love to connect.`,
  (i) => `${i.name}, I'm looking for people doing thoughtful work in ${i.industry || i.interest || 'tech'}, and your profile stood out. Happy to connect!`,
];

const an = (role: string) => `${/^[aeiou]/i.test(role) ? 'an' : 'a'} ${role}`;

export function introNote(input: IntroInput, variant: number): string {
  const i = { ...input, name: input.name.trim().split(/\s+/)[0] || 'there', role: input.role.trim(), industry: input.industry.trim(), interest: input.interest.trim() };
  const base = TEMPLATES[((variant % TEMPLATES.length) + TEMPLATES.length) % TEMPLATES.length]!(i);
  const signed = i.me.trim() ? `${base} ${i.me.trim()}` : base;
  return clip(signed.length <= NOTE_LIMIT ? signed : base);
}

export function clip(s: string, max = NOTE_LIMIT): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30)).replace(/[\s,.;:]+$/, '')}…`;
}

const POST_PROMPTS = [
  'What did you get wrong this fortnight, and what did it teach you?',
  'Explain one idea from class to someone who has never studied it.',
  'Share a number that surprised you and why it matters in Kenya.',
  'Which tool saved you an hour this week? Show how you use it.',
  'Tell the story of one conversation from a club meeting.',
  'Pick a paper or talk you finished. What is the one line worth keeping?',
  'What problem in agriculture or money keeps bothering you?',
  'Thank someone who helped you, and say exactly what they did.',
  'Show something half finished and ask for one piece of feedback.',
  'What do you believe about AI that your classmates do not?',
];
export const postPrompt = (n: number) => POST_PROMPTS[((n % POST_PROMPTS.length) + POST_PROMPTS.length) % POST_PROMPTS.length]!;
export const FIELDS = ['Fintech', 'Agri-tech', 'Cybersecurity', 'AI/ML'];
