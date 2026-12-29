import { expect, it } from 'vitest';

import { fr } from './fr';
import type { Text } from './i18n';

// French uses the singular for 0 and 1: "0 point", "1 livre".
// Texts with their own wording for those two:
const withSingular: Partial<Record<Text, Text[]>> = {
  '{count} points': ['0 points', '1 point'],
};
// Texts whose number is always 2 or more:
const alwaysPlural: Text[] = [
  '{count} pages',
  'With {count} suggestions or fewer, every book makes the list.',
  'The {count} books with the most points make the list.',
  'These books tied for the last {count} places. Choose {count} to complete the list.',
  'Choose up to {count} books until {date}. Give {count} points to your favourite, then {next}, down to 1. Use each number once. You can change your points until then.',
];

it('never puts a French plural after a number that can be 0 or 1', () => {
  const wrong = Object.entries(fr)
    .filter(([, french]) => /\{\w+\}\s+\p{L}+[sx](?!\p{L})/u.test(french))
    .map(([english]) => english as Text)
    .filter((text) => !alwaysPlural.includes(text) && !withSingular[text]);

  // Write "Votes reçus : {count}" instead, or add singular texts.
  expect(wrong).toEqual([]);
  for (const text of Object.values(withSingular).flat()) {
    expect(fr[text]).toMatch(/^[01] \p{L}*[^sx\P{L}](?!\p{L})/u);
  }
});
