import { useState } from 'react';
import { Link } from 'react-router-dom';

import { PopupBook } from '../components/popup-book';
import { Crowd } from '../components/popup-scenes';
import { chooseLanguage, getLanguage, t } from '../lib/i18n';
import './welcome-page.css';

const Flap = ({ title, text }: { title: string; text: string }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    // The whole tile, because a lifted flap is no longer over it.
    <li className="welcome-flap" onClick={() => setIsOpen(!isOpen)}>
      <h3>{title}</h3>
      <p>{text}</p>
      <button aria-expanded={isOpen} type="button">
        {title}
      </button>
    </li>
  );
};

// What visitors see at the club's address before they sign in.
export const WelcomePage = () => {
  const other = getLanguage() === 'fr' ? 'en' : 'fr';

  return (
    <div className="welcome">
      <header className="welcome-bar">
        <span className="mr-auto whitespace-nowrap text-xl font-extrabold">
          Book Club
        </span>
        <button
          aria-label={
            other === 'fr' ? 'Passer en français' : 'Switch to English'
          }
          className="welcome-language"
          onClick={() => chooseLanguage(other)}
          type="button"
        >
          {other.toUpperCase()}
        </button>
        <Link className="welcome-button" to="/login">
          {t('Sign in')}
        </Link>
      </header>
      <main>
        <PopupBook
          captions={[
            <>
              <h1>{t('Open up our book club')}</h1>
              <p>
                {t(
                  'A small website for our books, our votes and our meetings. Turn the page.',
                )}
              </p>
            </>,
            <>
              <h2>{t('We used to go digging')}</h2>
              <p>
                {t(
                  'In December our list ended up between WhatsApp and an Excel file. Then we had to find the book, the date and the place again.',
                )}
              </p>
            </>,
            <>
              <h2>{t('In December, we choose together')}</h2>
              <p>
                {t(
                  'Everyone suggests books, then gives points to five of them, from 5 down to 1. The top twelve make our year.',
                )}
              </p>
            </>,
            <>
              <h2>{t('We find the day that suits us')}</h2>
              <p>
                {t(
                  'Tick every date you can make. The one that works for most of us can become our meeting.',
                )}
              </p>
            </>,
            <>
              <h2>{t('Then we meet around a table')}</h2>
              <p>
                {t(
                  'Answer Coming, Maybe or Not coming. A reminder arrives by email before the day.',
                )}
              </p>
            </>,
            <>
              <h2>{t('It grows with us, if we want it to')}</h2>
              <p>
                {t(
                  'The empty leaves are for our ideas: a note on the book you suggest, our ratings, a memory of the evening. Nothing is decided.',
                )}
              </p>
            </>,
          ]}
        />
        <section className="welcome-section">
          <div className="welcome-width">
            <h2>{t('Lift the flaps')}</h2>
            <p>{t('This is what you’ll find once you’re in.')}</p>
            <ul className="welcome-flaps">
              <Flap
                text={t(
                  'The date, the place, the books and who is coming, as soon as you open it.',
                )}
                title={t('Next meeting')}
              />
              <Flap
                text={t(
                  'This year’s list, then everything we’ve read, year by year.',
                )}
                title={t('Our books')}
              />
              <Flap
                text={t(
                  'One email a week before, one the day before. You can turn them off.',
                )}
                title={t('Reminders')}
              />
              <Flap
                text={t(
                  'Subscribe once, and our meetings appear in your own calendar.',
                )}
                title={t('Your calendar')}
              />
              <Flap
                text={t(
                  'Each of us chooses. It opens on your phone, with nothing to install.',
                )}
                title={t('English or French')}
              />
            </ul>
          </div>
        </section>
        <section className="welcome-section welcome-section--plum">
          <div className="welcome-width welcome-ours">
            <h2>{t('Made by one of us, for all of us')}</h2>
            <div className="space-y-4">
              <p>
                {t(
                  'There are about fifteen of us, and this is only for us. You join by invitation, with no subscription and no ads.',
                )}
              </p>
              <p>{t('The talking stays on WhatsApp.')}</p>
            </div>
            <Crowd />
          </div>
        </section>
        <section className="welcome-section welcome-section--pink">
          <div className="welcome-width space-y-6 text-center">
            <h2>{t('You’re in the next chapter')}</h2>
            <Link className="welcome-button welcome-button--large" to="/login">
              {t('Sign in')}
            </Link>
            <p className="mx-auto">
              {t('New here? Ask your organizer for an invite link.')}
            </p>
          </div>
        </section>
      </main>
      <footer className="welcome-width py-7 text-base">
        {t('The books and dates on this page are examples.')}
      </footer>
    </div>
  );
};
