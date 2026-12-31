import type { SuggestionStatus } from '@book-club/shared';
import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ChatBubble } from '../components/chat-bubble';
import { Page, PageStatus } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import {
  useAskAgain,
  useDeleteDraft,
  useSendMessage,
  useSendSuggestion,
  useSuggestion,
  type Suggestion,
} from '../hooks/use-suggestions';
import { getLanguage, t, type Text } from '../lib/i18n';

const statusTexts: Record<Exclude<SuggestionStatus, 'draft'>, Text> = {
  sent: 'This suggestion was sent to the organizers.',
  question:
    'An organizer has a question. Answer it below, then check the summary and send it again.',
  approved: 'The organizers approved this suggestion.',
  declined: 'The organizers declined this suggestion.',
  live: 'This suggestion is now in the app.',
};

const Summary = ({ suggestion }: { suggestion: Suggestion }) => {
  const send = useSendSuggestion(suggestion.id);
  const { showToast } = useToast();
  const { summary } = suggestion;
  if (!summary) return null;

  return (
    <section className="space-y-4 rounded-[var(--radius-xl)] border-2 border-[color:var(--color-accent-primary)] p-5">
      <span className="tag inline-block">
        {summary.type === 'idea' ? t('Idea') : t('Problem')}
      </span>
      <h2 className="text-2xl font-extrabold leading-tight">
        {summary.title[getLanguage()]}
      </h2>
      <dl className="space-y-3">
        {(
          [
            ['What you want', summary.wanted],
            ['Why', summary.why],
            ['You’ll know it works when', summary.worksWhen],
          ] as const
        ).map(([name, value]) => (
          <div key={name}>
            <dt className="font-bold">{t(name)}</dt>
            <dd className="text-[color:var(--color-text-secondary)]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {suggestion.status === 'draft' || suggestion.status === 'question' ? (
        <Button
          className="w-full"
          disabled={send.isPending}
          onClick={() =>
            send.mutate(undefined, {
              onSuccess: () =>
                showToast({
                  title: t('Suggestion sent. Thank you.'),
                  variant: 'success',
                }),
            })
          }
          type="button"
        >
          {t('Send to the organizers')}
        </Button>
      ) : null}
    </section>
  );
};

// Asks again when the last message has no answer.
const Unanswered = ({ suggestion }: { suggestion: Suggestion }) => {
  const askAgain = useAskAgain(suggestion.id);

  return askAgain.isPending ? (
    <p role="status">{t('Thinking…')}</p>
  ) : (
    <div className="surface-tint space-y-3 p-5">
      <p role="alert">
        {suggestion.problem ?? t('The assistant has not answered yet.')}
      </p>
      <Button
        onClick={() => askAgain.mutate()}
        type="button"
        variant="secondary"
      >
        {t('Try again')}
      </Button>
    </div>
  );
};

const DeleteDraft = ({ id }: { id: number }) => {
  const deleteDraft = useDeleteDraft(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  return (
    <Button
      disabled={deleteDraft.isPending}
      onClick={() => {
        if (!window.confirm(t('Delete this draft and its messages?'))) return;
        deleteDraft.mutate(undefined, {
          onSuccess: () => {
            showToast({ title: t('Draft deleted.'), variant: 'success' });
            navigate('/suggestions');
          },
        });
      }}
      type="button"
      variant="ghost"
    >
      {t('Delete this draft')}
    </Button>
  );
};

const Chat = ({ suggestion }: { suggestion: Suggestion | null }) => {
  const navigate = useNavigate();
  const sendMessage = useSendMessage(suggestion?.id ?? null);
  const [text, setText] = useState('');
  const list = useRef<HTMLUListElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const messages = suggestion?.messages ?? [];
  const isUnanswered = messages.at(-1)?.author === 'member';
  const isDraft = !suggestion || suggestion.status === 'draft';
  // The member can write until they send it, and again when an organizer asks.
  const isOpen = isDraft || suggestion.status === 'question';
  // The summary is out of date until the question has an answer.
  const isAsked = messages.at(-1)?.author === 'admin';
  const isWaiting = sendMessage.isPending;
  const hasSummary = Boolean(suggestion?.summary) && !isWaiting && !isAsked;

  useEffect(() => {
    if (hasSummary) {
      // A summary can be taller than a phone, so start above it.
      list.current?.lastElementChild?.scrollIntoView({ block: 'start' });
    } else if (isWaiting || messages.length > 1) {
      // Not for a new chat, which starts with its notice.
      end.current?.scrollIntoView({ block: 'end' });
    }
  }, [hasSummary, isWaiting, messages.length]);

  return (
    <Page
      title={
        isDraft
          ? t('New suggestion')
          : (suggestion.summary?.title[getLanguage()] ?? t('Suggestion'))
      }
    >
      {isDraft ? (
        <p className="surface-base p-4 text-sm">
          {t(
            'You are chatting with an AI assistant. Messages go to OpenAI, and organizers can read them once you send your suggestion. Please leave out private details.',
          )}
        </p>
      ) : (
        <div className="space-y-3">
          <p>{t(statusTexts[suggestion.status as keyof typeof statusTexts])}</p>
          {suggestion.status === 'declined' ? (
            <p className="surface-tint whitespace-pre-line break-words p-4">
              {suggestion.declineReason ??
                t('We decided not to go ahead with this.')}
            </p>
          ) : null}
          <Link className="text-link inline-block" to="/suggestions">
            {t('All suggestions')}
          </Link>
        </div>
      )}
      <div className="space-y-4">
        <ul
          aria-label={t('Chat')}
          aria-live="polite"
          className="flex flex-col gap-3"
          ref={list}
        >
          <ChatBubble author="assistant">
            {t('What would you like to change, or what went wrong?')}
          </ChatBubble>
          {messages.map((message) => (
            <ChatBubble author={message.author} byYou key={message.id}>
              {message.text}
            </ChatBubble>
          ))}
          {isWaiting && !isUnanswered ? (
            <ChatBubble author="member" byYou>
              {sendMessage.variables}
            </ChatBubble>
          ) : null}
        </ul>
        {isWaiting ? (
          <p role="status">{t('Thinking…')}</p>
        ) : isOpen && isUnanswered ? (
          <Unanswered suggestion={suggestion!} />
        ) : suggestion && !isAsked ? (
          <Summary suggestion={suggestion} />
        ) : null}
      </div>
      {isOpen && !isUnanswered ? (
        <form
          className="sticky bottom-[var(--menu-height)] -mx-5 border-t border-[color:var(--color-border-soft)] bg-[color:var(--color-canvas-default)] px-5 py-3 sm:bottom-0"
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage.mutate(text, {
              onSuccess: (saved) => {
                setText('');
                if (!suggestion) {
                  navigate(`/suggestions/${saved.id}`, { replace: true });
                }
              },
            });
          }}
        >
          <label className="field-shell" htmlFor="message">
            {isAsked
              ? t('Your reply')
              : suggestion?.summary
                ? t('Something not right? Say what to change.')
                : t('Your message')}
          </label>
          <div className="flex items-end gap-2">
            <textarea
              className="field-input min-w-0 resize-none"
              disabled={isWaiting}
              id="message"
              maxLength={2000}
              onChange={(event) => setText(event.target.value)}
              required
              rows={2}
              value={isWaiting ? '' : text}
            />
            <Button
              aria-label={t('Send message')}
              className="h-12 w-12 flex-none px-0"
              disabled={isWaiting || !text.trim()}
              type="submit"
            >
              <ArrowUp aria-hidden className="h-5 w-5" />
            </Button>
          </div>
        </form>
      ) : null}
      {suggestion && isDraft && !isWaiting ? (
        <DeleteDraft id={suggestion.id} />
      ) : null}
      <div ref={end} />
    </Page>
  );
};

export const SuggestionPage = () => {
  const { id } = useParams();
  const { data, error } = useSuggestion(id ? Number(id) : null);
  if (id && !data) return <PageStatus error={error} />;

  return <Chat suggestion={data ?? null} />;
};
