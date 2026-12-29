import nodemailer from 'nodemailer';

import type { Language } from '../../../shared/src/types.js';
import { env } from '../env.js';

type AuthLinkTemplateInput = {
  name: string;
  resetUrl: string;
  expiresAt: string;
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
    return { delivered: false, mode: 'dev-log' as const, refused: 0 };
  }

  const transporter = createTransporter();
  if (!transporter || !env.smtpFrom) {
    throw new Error('SMTP is not configured.');
  }

  const { rejected } = await transporter.sendMail({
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

  // The mail server can refuse some addresses and still accept the others.
  return { delivered: true, mode: 'smtp' as const, refused: rejected.length };
};
