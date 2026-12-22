import type { Picked, Rule } from './selection';

export type Question = {
  instruction?: Rule;
  prompt: string;
  detail: string;
  locations: { name: string; pick: Picked }[];
  options: { label: string; text: string; sources: Picked[] }[];
};
export type ResponseChoice = number | 'manual' | undefined;

export type Reply = { choice: ResponseChoice; text: string; sources: Picked[] };

export function responseFor(
  question: Question,
  reply: Reply | undefined,
): Pick<Rule, 'text' | 'sources'> | undefined {
  if (!reply) return;

  const option = typeof reply.choice === 'number' ? question.options[reply.choice] : undefined;
  if (option) return { text: option.text, sources: option.sources };
  const text = reply.text.trim();
  if (reply.choice === 'manual' && text) return { text, sources: reply.sources };
  return undefined;
}
