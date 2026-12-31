import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from './components/app-shell';
import { CopyMessage } from './components/copy-message';
import { LanguageRoot } from './components/language-root';
import { ProtectedRoute } from './components/protected-route';
import { ToastProvider } from './components/ui/toast-provider';
import type { CurrentUser } from './hooks/use-auth';
import { formatDate, formatDeadline } from './lib/format';
import { setLanguage, translateServerMessage } from './lib/i18n';
import { DashboardPage } from './pages/dashboard-page';
import { DateSurveyDetailPage } from './pages/date-survey-detail-page';
import { SettingsPage } from './pages/settings-page';
import { SurveyDetailPage } from './pages/survey-detail-page';

const member: CurrentUser = {
  id: 1,
  email: 'member@example.com',
  name: 'Member',
  avatarUrl: null,
  role: 'user',
  active: true,
  language: 'en',
};
const emptyHome = {
  suggestionQuestions: [],
  nextMeeting: null,
  laterMeetings: [],
  datePolls: [],
  orders: [],
  session: null,
  laterBooks: [],
};
const closesAt = '2099-12-29T22:59:00.000Z';

let responses: Record<string, unknown>;
const fetchMock = vi.fn(async (input: RequestInfo | URL) => ({
  ok: true,
  json: async () => ({
    data: String(input) in responses ? responses[String(input)] : {},
    error: null,
  }),
}));

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <LanguageRoot>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route element={<SettingsPage />} path="/settings" />
              <Route element={<DashboardPage />} path="/" />
              <Route element={<SurveyDetailPage />} path="/surveys/:id" />
              <Route
                element={<DateSurveyDetailPage />}
                path="/date-surveys/:id"
              />
            </Routes>
          </MemoryRouter>
        </LanguageRoot>
      </ToastProvider>
    </QueryClientProvider>,
  );

const sentBody = (path: string) => {
  const call = (fetchMock.mock.calls as unknown[][]).find(
    ([url, init]) => url === path && (init as RequestInit)?.method === 'POST',
  );
  return call ? JSON.parse((call[1] as RequestInit).body as string) : undefined;
};

beforeEach(() => {
  setLanguage('en');
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  responses = {
    '/auth/me': member,
    '/auth/csrf': { csrfToken: 'token' },
    '/api/dashboard': emptyHome,
  };
});

describe('navigation', () => {
  const renderShell = (user: CurrentUser) =>
    render(
      <MemoryRouter>
        <AppShell currentUser={user}>Content</AppShell>
      </MemoryRouter>,
    );

  it('shows members two pages and organizers one more', () => {
    const { unmount } = renderShell(member);
    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Books' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Manage' })).toBeNull();
    unmount();

    renderShell({ ...member, role: 'admin' });
    expect(screen.getByRole('link', { name: 'Manage' })).toBeVisible();
  });
});

describe('someone who is not signed in', () => {
  const visit = (path: string) => {
    responses['/auth/me'] = null;
    return render(
      <QueryClientProvider client={new QueryClient()}>
        <LanguageRoot>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route element={<p>Sign-in form</p>} path="/login" />
              <Route
                element={<ProtectedRoute>Members only</ProtectedRoute>}
                path="*"
              />
            </Routes>
          </MemoryRouter>
        </LanguageRoot>
      </QueryClientProvider>,
    );
  };

  it('is welcomed at the main address and can change the language', async () => {
    visit('/');
    expect(
      await screen.findByRole('heading', { name: 'Open up our book club' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Members only')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Passer en français' }));
    expect(
      await screen.findByRole('heading', {
        name: 'Ouvre notre club de lecture',
      }),
    ).toBeInTheDocument();
    localStorage.clear();
  });

  it('is asked to sign in when a link leads to another page', async () => {
    visit('/meetings/5');
    expect(await screen.findByText('Sign-in form')).toBeVisible();
  });
});

describe('Home', () => {
  it('says so when nothing is planned', async () => {
    renderAt('/');
    expect(await screen.findByText('No meeting planned yet')).toBeVisible();
  });

  it('shows the next meeting, its books and the current answer', async () => {
    responses['/api/dashboard'] = {
      ...emptyHome,
      nextMeeting: {
        id: 5,
        date: '2099-01-13',
        time: '19:00',
        location: 'Cafe',
        books: [
          { id: 1, title: 'Dune', author: 'Frank Herbert', coverUrl: null },
          { id: 2, title: 'Emma', author: 'Jane Austen', coverUrl: null },
        ],
        myRsvp: 'maybe',
      },
    };
    renderAt('/');

    expect(await screen.findByText('Tue 13 January 2099')).toBeVisible();
    expect(screen.getByText('Dune')).toBeVisible();
    expect(screen.getByText('Emma')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows a question about a suggestion', async () => {
    responses['/api/dashboard'] = {
      ...emptyHome,
      suggestionQuestions: [{ id: 7, title: null, opening: 'Bring guests' }],
    };
    renderAt('/');

    expect(
      await screen.findByRole('link', {
        name: 'A question about your suggestion: Bring guests',
      }),
    ).toHaveAttribute('href', '/suggestions/7');
  });

  it('asks only for the answers still missing', async () => {
    responses['/api/dashboard'] = {
      ...emptyHome,
      session: {
        id: 3,
        title: '2100 reading list',
        status: 'open',
        closesAt,
        voted: false,
      },
      datePolls: [{ id: 4, title: 'Next', closesAt, answered: true }],
    };
    renderAt('/');

    expect(
      await screen.findByText('Vote for the 2100 reading list'),
    ).toBeVisible();
    expect(screen.queryByText(/which dates suit you/i)).toBeNull();
    expect(screen.getByText('Change the dates that suit you')).toBeVisible();
  });
});

it('keeps earlier dates when a member adds another', async () => {
  responses['/api/date-surveys/4'] = {
    id: 4,
    meetingId: null,
    title: 'Next',
    closesAt,
    status: 'open',
    time: '19:00',
    location: 'Cafe',
    bookId: null,
    confirmedOptionId: null,
    options: [
      { id: 10, proposedDate: '2099-02-01', votes: 1 },
      { id: 11, proposedDate: '2099-02-02', votes: 0 },
    ],
    votes: [{ id: 1, dateSurveyOptionId: 10, userId: member.id }],
  };
  renderAt('/date-surveys/4');

  fireEvent.click(
    await screen.findByRole('button', { name: /2 February 2099/ }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save my dates' }));

  await waitFor(() =>
    expect(sentBody('/api/date-surveys/4/vote')).toEqual({
      optionIds: [10, 11],
    }),
  );
});

it('moves points between books and leaves out your own', async () => {
  responses['/api/book-surveys/3'] = {
    id: 3,
    title: '2100 reading list',
    status: 'open',
    closesAt,
    maxVotes: 5,
    winnerCount: 12,
    voterCount: 1,
    myVotes: [
      { optionId: 1, points: 5 },
      { optionId: 2, points: 4 },
    ],
    options: ['Dune', 'Emma', 'It', 'Kim'].map((title, index) => ({
      id: index + 1,
      bookId: index + 1,
      title,
      author: 'Author',
      coverUrl: null,
      description: null,
      suggestedByUserId: title === 'Kim' ? member.id : null,
      chosen: false,
      score: null,
    })),
    tieBreak: null,
  };
  renderAt('/surveys/3');

  const target = await screen.findByLabelText('Points for It');
  expect(screen.queryByLabelText('Points for Kim')).toBeNull();
  expect(screen.getByText('Your suggestion')).toBeVisible();
  fireEvent.change(target, { target: { value: '5' } });
  expect(screen.getByLabelText('Points for Dune')).toHaveValue('0');
  fireEvent.click(screen.getByRole('button', { name: 'Save my points' }));

  await waitFor(() =>
    expect(sentBody('/api/book-surveys/3/vote')).toEqual({
      votes: [
        { optionId: 2, points: 4 },
        { optionId: 3, points: 5 },
      ],
    }),
  );
});

describe('French', () => {
  it('is used for members who chose it', async () => {
    responses['/auth/me'] = { ...member, language: 'fr' };
    renderAt('/');
    expect(await screen.findByText('Aucune rencontre prévue')).toBeVisible();
    expect(document.documentElement.lang).toBe('fr');
  });

  it('can be chosen in Settings', async () => {
    const settings = {
      emailsOn: true,
      dayBeforeOn: true,
      language: 'en',
      calendarUrl: 'https://club.example/api/calendar/1/abc.ics',
    };
    responses['/api/settings'] = settings;
    renderAt('/settings');
    const select = await screen.findByLabelText('Language');
    responses['/auth/me'] = { ...member, language: 'fr' };
    responses['/api/settings'] = { ...settings, language: 'fr' };
    fireEvent.change(select, { target: { value: 'fr' } });

    expect(await screen.findByLabelText('Langue')).toHaveValue('fr');
    const saved = (fetchMock.mock.calls as unknown[][]).find(
      ([, init]) => (init as RequestInit)?.method === 'PATCH',
    );
    expect(JSON.parse((saved![1] as RequestInit).body as string)).toEqual({
      ...settings,
      language: 'fr',
    });
  });

  it('covers dates and what the server answers', () => {
    setLanguage('fr');
    expect(formatDate('2099-01-01')).toBe('jeudi 1er janvier 2099');
    expect(translateServerMessage('Voting is closed.')).toBe(
      'Le vote est clos.',
    );
    expect(
      translateServerMessage('“Dune” is already planned for another meeting.'),
    ).toBe('«\u00a0Dune\u00a0» est déjà prévu pour une autre rencontre.');
  });
});

describe('Settings', () => {
  const settings = {
    emailsOn: true,
    dayBeforeOn: true,
    language: 'en',
    calendarUrl: 'https://club.example/api/calendar/1/abc.ics',
  };

  it('offers suggestions only when they are set up', async () => {
    responses['/api/settings'] = settings;
    const { unmount } = renderAt('/settings');
    await screen.findByLabelText('Language');
    expect(screen.queryByRole('link', { name: 'Open suggestions' })).toBeNull();
    unmount();

    responses['/api/settings'] = { ...settings, suggestionsOn: true };
    renderAt('/settings');
    expect(
      await screen.findByRole('link', { name: 'Open suggestions' }),
    ).toHaveAttribute('href', '/suggestions');
  });

  it('turns off only the day-before reminder', async () => {
    responses['/api/settings'] = settings;
    renderAt('/settings');
    const box = await screen.findByLabelText(
      'Remind me the day before a meeting',
    );
    expect(box).toBeChecked();
    fireEvent.click(box);

    expect(
      await screen.findByText('You will not get a reminder the day before.'),
    ).toBeVisible();
    const saved = (fetchMock.mock.calls as unknown[][]).find(
      ([, init]) => (init as RequestInit)?.method === 'PATCH',
    );
    expect(JSON.parse((saved![1] as RequestInit).body as string)).toMatchObject(
      { emailsOn: true, dayBeforeOn: false },
    );
  });

  it('offers no day-before reminder when all emails are off', async () => {
    responses['/api/settings'] = { ...settings, emailsOn: false };
    renderAt('/settings');
    const box = await screen.findByLabelText(
      'Remind me the day before a meeting',
    );
    expect(box).toBeDisabled();
    expect(box).not.toBeChecked();
    expect(
      screen.getByRole('link', { name: 'Subscribe to the calendar' }),
    ).toHaveAttribute('href', 'webcal://club.example/api/calendar/1/abc.ics');
  });
});

describe('the message for the chat', () => {
  it('can be shared where the browser allows it', () => {
    const show = () =>
      render(
        <ToastProvider>
          <CopyMessage text="Hello" />
        </ToastProvider>,
      );
    const { unmount } = show();
    expect(screen.queryByRole('button', { name: 'Share message' })).toBeNull();
    unmount();

    const share = vi.fn(async () => undefined);
    Object.assign(navigator, { share });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Share message' }));
    expect(share).toHaveBeenCalledWith({ text: 'Hello' });
    Reflect.deleteProperty(navigator, 'share');
  });
});

describe('dates', () => {
  it('are written the way people say them', () => {
    expect(formatDate('2099-01-13')).toBe('Tue 13 January 2099');
    expect(formatDate(`${new Date().getFullYear()}-06-05`)).toMatch(
      /^\w{3} 5 June$/,
    );
  });

  it('leave out the time for a deadline at the end of the day', () => {
    const at = (time: string) => new Date(`2099-01-13T${time}`).toISOString();
    expect(formatDeadline(at('23:59:00'))).toBe('Tue 13 January 2099');
    expect(formatDeadline(at('18:30:00'))).toBe('Tue 13 January 2099, 18:30');
  });
});
