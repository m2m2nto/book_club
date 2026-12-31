import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { ChatBubble } from '../components/chat-bubble';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import {
  useApprove,
  useAskMember,
  useDecline,
  useReview,
  type PublicText,
  type Review,
} from '../hooks/use-review';
import { getLanguage, t } from '../lib/i18n';
import { describeSender } from './review-list-page';

const secondary = 'text-[color:var(--color-text-secondary)]';

const Field = ({
  label,
  rows = 2,
  maxLength,
  value,
  onChange,
}: {
  label: string;
  rows?: number;
  maxLength: number;
  value: string;
  onChange: (value: string) => void;
}) => (
  <label className="field-shell">
    {label}
    <textarea
      className="field-input"
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
      required
      rows={rows}
      value={value}
    />
  </label>
);

// A question or a reason for the member, who gets it by email too.
const MessageForm = ({
  label,
  maxLength,
  send,
  isSending,
  onSend,
  onCancel,
}: {
  label: string;
  maxLength: number;
  send: string;
  isSending: boolean;
  onSend: (text: string) => void;
  onCancel: () => void;
}) => {
  const [text, setText] = useState('');

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(text);
      }}
    >
      <Field
        label={label}
        maxLength={maxLength}
        onChange={setText}
        rows={3}
        value={text}
      />
      <div className="flex flex-wrap gap-3">
        <Button disabled={isSending || !text.trim()} type="submit">
          {send}
        </Button>
        <Button onClick={onCancel} type="button" variant="ghost">
          {t('Cancel')}
        </Button>
      </div>
    </form>
  );
};

const Decision = ({
  review,
  publicText,
}: {
  review: Review;
  // Missing while the member still has a question to answer.
  publicText?: PublicText;
}) => {
  const [writing, setWriting] = useState<'question' | 'decline' | null>(null);
  const approve = useApprove(review.id);
  const ask = useAskMember(review.id);
  const decline = useDecline(review.id);
  const { showToast } = useToast();
  const succeed = (title: string) => ({
    onSuccess: () => {
      setWriting(null);
      showToast({ title, variant: 'success' });
      window.scrollTo(0, 0);
    },
  });
  const isComplete =
    publicText &&
    [
      ...Object.values(publicText.title),
      ...Object.values(publicText.summary),
      publicText.text,
    ].every((text) => text.trim());

  return (
    <section className="surface-tint space-y-4 p-5">
      <h2 className="text-xl font-extrabold">{t('Your decision')}</h2>
      {writing === 'question' ? (
        <MessageForm
          isSending={ask.isPending}
          label={t('Your question for {name}', { name: review.author })}
          maxLength={2000}
          onCancel={() => setWriting(null)}
          onSend={(text) =>
            ask.mutate({ text }, succeed(t('Your question was sent.')))
          }
          send={t('Send the question')}
        />
      ) : writing === 'decline' ? (
        <MessageForm
          isSending={decline.isPending}
          label={t('Why not? {name} will read this.', { name: review.author })}
          maxLength={1000}
          onCancel={() => setWriting(null)}
          onSend={(reason) =>
            decline.mutate({ reason }, succeed(t('Suggestion declined.')))
          }
          send={t('Decline the suggestion')}
        />
      ) : (
        <>
          <p>
            {publicText
              ? t(
                  'Approving publishes the English title and summary and the text above on GitHub, where anyone can read them. The chat and the member’s name stay here.',
                )
              : t('You can approve it once {name} has answered.', {
                  name: review.author,
                })}
          </p>
          <div className="flex flex-wrap gap-3">
            {publicText ? (
              <>
                <Button
                  disabled={approve.isPending || !isComplete}
                  onClick={() => {
                    if (
                      window.confirm(
                        t('Publish this text on GitHub for anyone to read?'),
                      )
                    ) {
                      approve.mutate(
                        publicText,
                        succeed(t('Suggestion approved.')),
                      );
                    }
                  }}
                  type="button"
                >
                  {approve.isPending
                    ? t('Publishing…')
                    : t('Approve and publish')}
                </Button>
                <Button
                  disabled={approve.isPending}
                  onClick={() => setWriting('question')}
                  type="button"
                  variant="secondary"
                >
                  {t('Ask a question')}
                </Button>
              </>
            ) : null}
            <Button
              disabled={approve.isPending}
              onClick={() => setWriting('decline')}
              type="button"
              variant="secondary"
            >
              {t('Decline')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
};

// What the assistant wrote, for the organizer to correct before it is public.
const ToDecide = ({ review }: { review: Review }) => {
  const [title, setTitle] = useState(review.title ?? { en: '', fr: '' });
  const [summary, setSummary] = useState(review.summary ?? { en: '', fr: '' });
  const [text, setText] = useState(review.text ?? '');

  return (
    <>
      <Section title={t('What members will see')}>
        <p className={secondary}>
          {t('Shown to everyone once approved, without a name.')}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('Title in English')}
            maxLength={200}
            onChange={(en) => setTitle({ ...title, en })}
            value={title.en}
          />
          <Field
            label={t('Title in French')}
            maxLength={200}
            onChange={(fr) => setTitle({ ...title, fr })}
            value={title.fr}
          />
          <Field
            label={t('Summary in English')}
            maxLength={500}
            onChange={(en) => setSummary({ ...summary, en })}
            rows={3}
            value={summary.en}
          />
          <Field
            label={t('Summary in French')}
            maxLength={500}
            onChange={(fr) => setSummary({ ...summary, fr })}
            rows={3}
            value={summary.fr}
          />
        </div>
      </Section>
      <Section title={t('What Claude will build from')}>
        <Field
          label={t(
            'Correct anything that is wrong or missing before you approve. Keep it in English.',
          )}
          maxLength={20_000}
          onChange={setText}
          rows={20}
          value={text}
        />
      </Section>
      <Decision publicText={{ title, summary, text }} review={review} />
    </>
  );
};

const Approved = ({ review }: { review: Review }) => {
  const { showToast } = useToast();
  const command = `/suggestion ${review.issueNumber}`;

  return (
    <>
      {review.status === 'approved' ? (
        <>
          <Section title={t('Start building')}>
            <p>{t('In Claude Code, run:')}</p>
            <div className="surface-base flex items-center justify-between gap-3 p-4">
              <code className="text-lg font-bold">{command}</code>
              <Button
                onClick={() => {
                  navigator.clipboard.writeText(command).then(
                    () =>
                      showToast({
                        title: t('Command copied.'),
                        variant: 'success',
                      }),
                    () =>
                      showToast({
                        title: t('Could not copy the command.'),
                        variant: 'error',
                      }),
                  );
                }}
                type="button"
                variant="secondary"
              >
                {t('Copy')}
              </Button>
            </div>
            <p>
              {t(
                'Claude shows you a plan first and waits for your OK. It never merges.',
              )}
            </p>
          </Section>
          <Section title={t('What happens next')}>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                {t('You agree to the plan. Claude opens a pull request.')}
              </li>
              <li>{t('You review it, then run /release.')}</li>
              <li>
                {t('{name} is told that it is live, by the next day.', {
                  name: review.author,
                })}
              </li>
            </ol>
          </Section>
        </>
      ) : (
        <p>{t('This suggestion is now in the app.')}</p>
      )}
      {review.issueUrl ? (
        <a
          className="text-link inline-block"
          href={review.issueUrl}
          rel="noreferrer"
          target="_blank"
        >
          {t('See the issue on GitHub')}
        </a>
      ) : null}
    </>
  );
};

export const ReviewPage = () => {
  const { data: review, error } = useReview(Number(useParams().id));
  if (!review) return <PageStatus error={error} />;

  return (
    <Page
      intro={describeSender(review)}
      title={review.title?.[getLanguage()] ?? review.opening}
      tone="sun"
    >
      <details className="surface-base p-4">
        <summary className="min-h-8 cursor-pointer font-bold">
          {t('Read the chat ({count})', { count: review.messages.length })}
        </summary>
        <ul className="mt-3 flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[color:var(--color-canvas-default)] p-3">
          {review.messages.map((message) => (
            <ChatBubble author={message.author} key={message.id}>
              {message.text}
            </ChatBubble>
          ))}
        </ul>
      </details>
      {review.status === 'sent' ? (
        <ToDecide key={review.sentAt} review={review} />
      ) : review.status === 'question' ? (
        <Decision review={review} />
      ) : review.status === 'declined' ? (
        <Section title={t('Declined')}>
          <p className="whitespace-pre-line break-words">
            {review.declineReason ?? t('We decided not to go ahead with this.')}
          </p>
        </Section>
      ) : (
        <Approved review={review} />
      )}
    </Page>
  );
};
