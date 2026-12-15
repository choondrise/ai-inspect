// Reserve exact filenames before resolving an unambiguous change of name.
export function exampleMatches(outputs: readonly string[], examples: readonly string[]) {
  const format = (name: string) => name.split('.').at(-1)?.toLowerCase();
  const matches = new Map<string, string>();
  const remaining = examples.filter((name) => !outputs.includes(name));
  const unmatched = outputs.filter((name) => !examples.includes(name));
  for (const output of outputs) {
    if (examples.includes(output)) matches.set(output, output);
    else {
      const same = (name: string) => format(name) === format(output);
      const candidates = remaining.filter(same);
      if (candidates.length === 1 && unmatched.filter(same).length === 1)
        matches.set(output, candidates[0]!);
    }
  }
  return matches;
}
