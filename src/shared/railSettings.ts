import { z } from 'zod';

export const railPreset = z.enum(['lift', 'trace', 'fade']);
export type RailPreset = z.infer<typeof railPreset>;
export type WaitScreen = 'replyWait' | 'setupWait' | 'reviewWait';
export type RailSettings = Record<WaitScreen, RailPreset>;

export const approvedRail: RailSettings = {
  replyWait: 'lift',
  setupWait: 'trace',
  reviewWait: 'trace',
};
export const finishDuration = 1200;
export const completion = {
  replyWait: {
    en: ['Reply ready', 'Read the reply and continue the conversation.'],
    hr: ['Odgovor je spreman', 'Pročitajte odgovor i nastavite razgovor.'],
  },
  setupWait: {
    en: ['Trial setup ready', 'Choose your test inputs and confirm the suggested checks.'],
    hr: ['Proba je pripremljena', 'Odaberite probne ulaze i potvrdite predložene provjere.'],
  },
  reviewWait: {
    en: ['Comparison complete', 'Review the results and any differences before publishing.'],
    hr: ['Usporedba je dovršena', 'Prije objave pregledajte rezultate i moguće razlike.'],
  },
} as const;
