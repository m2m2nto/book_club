// Loaded into the test server by playwright.config.ts, so that no test talks to
// OpenAI or GitHub. The first message gets a question, later ones a summary, and
// "fail" an error the first time. GitHub accepts every issue.
const realFetch = globalThis.fetch;
let hasFailed = false;
let lastIssue = 0;

const brief = {
  type: 'idea',
  title: {
    en: 'Bring guests to a meeting',
    fr: 'Venir avec des invités à une rencontre du club',
  },
  summary: {
    en: 'Say how many guests you are bringing when you answer Coming.',
    fr: 'Indique combien d’invités t’accompagnent quand tu réponds que tu viens.',
  },
  memberSummary: {
    wanted: 'Say how many guests I am bringing.',
    why: 'The host has to plan chairs and food.',
    worksWhen: 'Everyone sees my guests on the meeting page.',
  },
  today: 'Members answer only for themselves.',
  wanted: 'Members can add a number of guests.',
  why: 'The host has to plan chairs and food.',
  acceptanceCriteria: ['The meeting page shows the guests.'],
  outOfScope: [],
  openQuestions: [],
  steps: null,
};

globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.github.com/')) {
    if (init.method === 'GET') return Response.json([]);
    lastIssue += 1;
    return Response.json({
      number: lastIssue,
      labels: [{ name: 'suggestion' }],
    });
  }
  if (!String(url).startsWith('https://api.openai.com/')) {
    return realFetch(url, init);
  }
  const said = JSON.parse(init.body).input.filter(
    ({ role }) => role === 'user',
  );
  if (said.at(-1).content.includes('fail') && !hasFailed) {
    hasFailed = true;
    return Response.json({}, { status: 500 });
  }
  hasFailed = false;
  const answer =
    said.length === 1
      ? { reply: 'Who needs to know about your guests?', brief: null }
      : { reply: 'Thanks. Is this what you mean?', brief };
  return Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        content: [{ type: 'output_text', text: JSON.stringify(answer) }],
      },
    ],
  });
};
