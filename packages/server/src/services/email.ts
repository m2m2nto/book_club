import nodemailer from 'nodemailer';

import type { Language } from '../../../shared/src/types.js';
import { env } from '../env.js';

type ReminderTemplateInput = {
  meetingTitle: string;
  date: string;
  time: string;
  location: string;
  meetingId: number;
};

type AuthLinkTemplateInput = {
  name: string;
  resetUrl: string;
  expiresAt: string;
};

const reminderDetails = (
  { meetingTitle, date, time, location }: ReminderTemplateInput,
  language: Language,
) =>
  language === 'fr'
    ? [
        `Livres : ${meetingTitle}`,
        `Date : ${date}`,
        `Heure : ${time}`,
        `Lieu : ${location}`,
      ]
    : [
        `Books: ${meetingTitle}`,
        `Date: ${date}`,
        `Time: ${time}`,
        `Location: ${location}`,
      ];

export const renderSevenDayReminder = (
  input: ReminderTemplateInput,
  language: Language,
) => {
  const isFrench = language === 'fr';
  return {
    subject: isFrench
      ? `Rappel du club de lecture : ${input.meetingTitle}, c’est bientôt`
      : `Book Club Reminder: ${input.meetingTitle} is coming up`,
    text: [
      isFrench
        ? 'La prochaine rencontre du club de lecture a lieu dans environ 7 jours.'
        : 'Your next book club meeting is in about 7 days.',
      '',
      ...reminderDetails(input, language),
      '',
      `${isFrench ? 'Dis-nous ici si tu viens :' : 'Please RSVP here:'} ${env.clientUrl}/meetings/${input.meetingId}`,
    ].join('\n'),
  };
};

export const renderRsvpRequest = (
  input: ReminderTemplateInput,
  language: Language,
) => {
  const isFrench = language === 'fr';
  return {
    subject: isFrench
      ? `Est-ce que tu viens ? ${input.meetingTitle}`
      : `Please RSVP for ${input.meetingTitle}`,
    text: [
      isFrench
        ? 'Merci de confirmer ta présence à la prochaine rencontre.'
        : 'Please confirm your attendance for the upcoming meeting.',
      '',
      ...reminderDetails(input, language),
      '',
      `${isFrench ? 'Réponds ici :' : 'RSVP here:'} ${env.clientUrl}/meetings/${input.meetingId}`,
    ].join('\n'),
  };
};

export const renderOneDayFollowUp = (
  input: ReminderTemplateInput,
  language: Language,
) => {
  const isFrench = language === 'fr';
  return {
    subject: isFrench
      ? `Dernier rappel, est-ce que tu viens ? ${input.meetingTitle}`
      : `Final RSVP reminder for ${input.meetingTitle}`,
    text: [
      isFrench
        ? 'La rencontre a lieu demain et nous attendons encore ta réponse.'
        : 'Your meeting is tomorrow and we still need your RSVP.',
      '',
      ...reminderDetails(input, language),
      '',
      `${isFrench ? 'Réponds ici :' : 'Respond here:'} ${env.clientUrl}/meetings/${input.meetingId}`,
    ].join('\n'),
  };
};

export const renderInviteEmail = (
  { name, resetUrl, expiresAt }: AuthLinkTemplateInput,
  language: Language,
) =>
  language === 'fr'
    ? {
        subject: 'Ton invitation à Book Club Journal',
        text: [
          `Bonjour ${name},`,
          '',
          'On t’invite à rejoindre l’espace de ton club de lecture.',
          'Utilise le lien ci-dessous pour choisir ton mot de passe et te connecter :',
          '',
          resetUrl,
          '',
          `Ce lien expire le ${expiresAt}.`,
        ].join('\n'),
      }
    : {
        subject: 'You are invited to Book Club Journal',
        text: [
          `Hi ${name},`,
          '',
          'You have been invited to join your book club workspace.',
          'Use the link below to set your password and sign in:',
          '',
          resetUrl,
          '',
          `This link expires at ${expiresAt}.`,
        ].join('\n'),
      };

export const renderPasswordResetEmail = (
  { name, resetUrl, expiresAt }: AuthLinkTemplateInput,
  language: Language,
) =>
  language === 'fr'
    ? {
        subject: 'Réinitialise ton mot de passe Book Club Journal',
        text: [
          `Bonjour ${name},`,
          '',
          'Nous avons reçu une demande de réinitialisation de ton mot de passe.',
          'Utilise le lien ci-dessous pour en choisir un nouveau :',
          '',
          resetUrl,
          '',
          `Ce lien expire le ${expiresAt}.`,
          'Si tu n’as rien demandé, tu peux ignorer cet e-mail.',
        ].join('\n'),
      }
    : {
        subject: 'Reset your Book Club Journal password',
        text: [
          `Hi ${name},`,
          '',
          'We received a request to reset your password.',
          'Use the link below to choose a new password:',
          '',
          resetUrl,
          '',
          `This link expires at ${expiresAt}.`,
          'If you did not request this change, you can ignore this email.',
        ].join('\n'),
      };

// Ends every email that members can turn off.
export const withOptOutNote = (text: string, language: Language) =>
  `${text}\n\n--\n${
    language === 'fr'
      ? 'Pour ne plus recevoir ces e-mails, décoche-les dans les Réglages :'
      : 'To stop these emails, untick them in Settings:'
  } ${env.clientUrl}/settings`;

export const isEmailConfigured = () =>
  env.nodeEnv !== 'production' ||
  Boolean(
    env.smtpHost &&
    env.smtpPort &&
    env.smtpUser &&
    env.smtpPass &&
    env.smtpFrom,
  );

const createTransporter = () => {
  if (!env.smtpHost || !env.smtpPort || !env.smtpUser || !env.smtpPass) {
    return null;
  }

  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });
};

export const sendEmail = async ({
  // Hidden recipients still need a visible one: the club's own address.
  to = env.smtpFrom ?? '',
  bcc,
  subject,
  text,
  calendar,
}: {
  to?: string;
  bcc?: string[];
  subject: string;
  text: string;
  calendar?: string | undefined;
}) => {
  if (env.nodeEnv !== 'production') {
    console.log('[email:dev]', {
      toDomain: to.includes('@') ? to.split('@')[1] : 'unknown',
      ...(bcc ? { hiddenRecipients: bcc.length } : {}),
      subject,
      textPreview: `${text.slice(0, 80)}${text.length > 80 ? '…' : ''}`,
    });
    return { delivered: false, mode: 'dev-log' as const };
  }

  const transporter = createTransporter();
  if (!transporter || !env.smtpFrom) {
    throw new Error('SMTP is not configured.');
  }

  await transporter.sendMail({
    from: env.smtpFrom,
    to,
    bcc,
    subject,
    text,
    attachments: calendar
      ? [
          {
            filename: 'meeting.ics',
            content: calendar,
            contentType: 'text/calendar; charset=utf-8',
          },
        ]
      : [],
  });

  return { delivered: true, mode: 'smtp' as const };
};
