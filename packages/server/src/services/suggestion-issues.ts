import type { SuggestionBrief } from '../../../shared/src/types.js';
import { env } from '../env.js';

const LABEL = 'suggestion';

type Issue = {
  number: number;
  body: string | null;
  state: 'open' | 'closed';
  state_reason: string | null;
  labels: Array<{ name: string }>;
  user: { login: string } | null;
  pull_request?: unknown;
};

const github = async <T>(path: string, method = 'GET', body?: object) => {
  const response = await fetch(
    `https://api.github.com/repos/${env.githubRepository}${path}`,
    {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${env.githubToken}`,
        'content-type': 'application/json',
        'user-agent': 'book-club',
        'x-github-api-version': '2026-03-10',
      },
      signal: AbortSignal.timeout(20_000),
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} to ${method} ${path}`);
  }
  return (await response.json()) as T;
};

const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

// What Claude builds from, before an organizer edits it.
export const toIssueText = (brief: SuggestionBrief) =>
  [
    ['Type', brief.type === 'idea' ? 'Idea' : 'Problem'],
    ['Today', brief.today],
    ['How to make it happen', brief.steps ?? ''],
    ['Wanted', brief.wanted],
    ['Why', brief.why],
    ['Done when', list(brief.acceptanceCriteria)],
    ['Not included', list(brief.outOfScope)],
    ['Open questions', list(brief.openQuestions)],
  ]
    .filter(([, text]) => text)
    .map(([heading, text]) => `## ${heading}\n${text}`)
    .join('\n\n');

// A member may have typed an @, which would notify a stranger on GitHub, and
// a hidden comment would not show to whoever reads the issue there.
const clean = (text: string) =>
  text.replace(/@(?=\w)/g, '@\u200b').replaceAll('<!--', '&lt;!--');

// Creates the public issue, or updates the one an earlier try left behind: the
// hidden marker tells which suggestion it is for.
export const publishIssue = async ({
  id,
  createdAt,
  title,
  summary,
  text,
}: {
  id: number;
  createdAt: string;
  title: string;
  summary: string;
  text: string;
}) => {
  const marker = `<!-- suggestion ${id} ${createdAt} -->`;
  const content = {
    title: clean(title),
    body: `${clean(summary)}\n\n${clean(text)}\n\n${marker}`,
    labels: [LABEL],
  };
  // Anyone can open an issue here, so only the owner's count.
  const owner = env.githubRepository!.split('/')[0]!;
  const recent = await github<Issue[]>(
    `/issues?state=all&per_page=100&creator=${encodeURIComponent(owner)}`,
  );
  const earlier = recent.find(
    (issue) =>
      !issue.pull_request &&
      issue.user?.login.toLowerCase() === owner.toLowerCase() &&
      issue.body?.includes(marker),
  );
  const issue = await (earlier
    ? github<Issue>(`/issues/${earlier.number}`, 'PATCH', content)
    : github<Issue>('/issues', 'POST', content));

  // GitHub can leave a label out without an error, and /suggestion needs it.
  const hasLabel = (labels: Issue['labels']) =>
    labels.some(({ name }) => name === LABEL);
  if (
    !hasLabel(issue.labels) &&
    !hasLabel(
      await github<Issue['labels']>(`/issues/${issue.number}/labels`, 'POST', {
        labels: [LABEL],
      }),
    )
  ) {
    throw new Error(`Issue ${issue.number} has no "${LABEL}" label`);
  }
  return issue.number;
};

export const issueUrl = (issueNumber: number) =>
  `https://github.com/${env.githubRepository}/issues/${issueNumber}`;

// Merging a pull request that closes the issue closes it as completed.
export const getIssueOutcome = async (issueNumber: number) => {
  const issue = await github<Issue>(`/issues/${issueNumber}`);
  if (issue.state === 'open') return 'open';
  return issue.state_reason === 'completed' ? 'completed' : 'abandoned';
};
