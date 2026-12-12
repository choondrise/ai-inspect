import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const files = git('ls-files', '-z').split('\0').filter(Boolean);
assert.ok(files.includes('package-lock.json'));
for (const path of files) {
  assert.doesNotMatch(path, /\.(?:docx?|xlsx?|pdf|zip|pem|key)$|(^|\/)\.env|_local\.html$/i);
  assert.doesNotMatch(path, /[\u2013\u2014]/);
  if (path.endsWith('.png')) {
    assert.equal(path, 'assets/branding/ai-inspect-logo.png');
    continue;
  }
  const source = readFileSync(path, 'utf8');
  assert.doesNotMatch(source, /[\u2013\u2014]/, path);
  assert.doesNotMatch(source, /supabase\s+config\s+push/i, path);
  if (path.endsWith('.md')) {
    for (const [, target] of source.matchAll(/\]\(([^)]+)\)/g)) {
      if (!target.startsWith('https://') && !target.startsWith('../Choondrise-Standards/'))
        assert.ok(existsSync(resolve(dirname(path), target.split('#')[0])), target);
    }
  }
}
if (process.env.CI) {
  const base = process.env.CHECK_BASE_SHA;
  const range =
    base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base) ? base + '..HEAD' : 'HEAD';
  for (const sha of git('rev-list', '--no-merges', range).split('\n').filter(Boolean)) {
    const subject = git('show', '-s', '--format=%s', sha);
    const [prefix, ...description] = subject.split(': ');
    const type = prefix.split('(')[0].replace(/!$/, '');
    assert.ok(
      [
        'feat',
        'fix',
        'docs',
        'test',
        'refactor',
        'chore',
        'ci',
        'build',
        'perf',
        'style',
        'revert',
      ].includes(type),
    );
    const scope = prefix.slice(type.length).replace(/!$/, '');
    if (scope) assert.match(scope, /^\([a-z0-9-]+\)$/);
    assert.match(description.join(': '), /^[a-z]/);
    assert.ok(subject.length <= 72 && !subject.endsWith('.'));
    git('diff-tree', '--root', '-r', '--check', sha);
  }
}
console.log('Checked tracked paths, text, file scope and local links');
