import type { RailPreset } from '../../shared/railSettings';

export const animationOptions = [
  { value: 'lift', label: 'Lift' },
  { value: 'trace', label: 'Trace' },
  { value: 'fade', label: 'Fade' },
] as const;
export const captions: Record<RailPreset, string> = {
  lift: 'Earlier messages move up first, then the new update rises into place.',
  trace: 'The line draws to the next dot, then the new message unfolds beside it.',
  fade: 'A quiet transition between messages, with no sliding or pulsing.',
};
export const waitTimes = [
  { value: 'start', label: 'Preview' },
  { value: 'minute', label: '+1 min' },
  { value: 'long', label: '+5 min' },
  { value: 'done', label: 'Done' },
] as const;
export type TimeChoice = (typeof waitTimes)[number]['value'];
export const offsets = { start: 0, minute: 60, long: 300, done: 0 };

// The previous version recorded layouts and individual animation settings.
export function currentChoices(value: unknown, legacy = false) {
  if (!legacy || !value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key]) => !['replyWait', 'setupWait', 'reviewWait'].includes(key),
    ),
  );
}
