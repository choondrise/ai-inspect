import type { Rule } from '../features/workflows/comparison';
import { joinCases, type TrialConfiguration } from '../features/workflows/trialCases';
import type { SavedCard } from './workflow';

export type Retry = { configs: TrialConfiguration[]; rules: Rule[]; card: SavedCard };

export function restoreCases(
  retry: Retry | undefined,
  card: SavedCard | undefined,
  multiple: boolean,
) {
  if (!retry || !card || (!multiple && retry.configs.length > 1)) return;
  const previous = retry.card;
  if (
    card.inputs.length !== previous.inputs.length ||
    card.inputs.some(
      (slot, i) =>
        slot.name !== previous.inputs[i]?.name || slot.original !== previous.inputs[i]?.original,
    ) ||
    card.outputs.length !== previous.outputs.length ||
    card.outputs.some((name, i) => name !== previous.outputs[i])
  )
    return;
  // Regenerated examples need fresh approval even if their names are unchanged.
  return joinCases(
    retry.configs.map((config) => ({
      testFiles: config.testFiles,
      referenceFiles: config.referenceFiles,
      references: config.references.filter((ref) => ref.fileId !== undefined),
    })),
  );
}
