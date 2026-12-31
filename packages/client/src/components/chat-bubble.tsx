import type { PropsWithChildren } from 'react';

import type { ChatMessage } from '../hooks/use-suggestions';
import { t } from '../lib/i18n';
import { cn } from '../lib/utils';

// One message in a suggestion's chat, inside a flex column list.
export const ChatBubble = ({
  author,
  byYou = false,
  children,
}: PropsWithChildren<{ author: ChatMessage['author']; byYou?: boolean }>) => (
  <li
    className={cn(
      'max-w-[85%] whitespace-pre-line break-words rounded-[var(--radius-xl)] px-4 py-3',
      author === 'member'
        ? 'self-end bg-[color:var(--color-accent-primary)] text-[color:var(--color-text-inverse)]'
        : author === 'admin'
          ? 'surface-tint self-start'
          : 'surface-base self-start',
    )}
  >
    {author === 'admin' ? (
      <span className="block text-sm font-bold">{t('Organizer:')} </span>
    ) : (
      <span className="sr-only">
        {author === 'assistant'
          ? t('Assistant:')
          : byYou
            ? t('You:')
            : t('Member:')}{' '}
      </span>
    )}
    {children}
  </li>
);
