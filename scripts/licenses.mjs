import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { packages } = read('package-lock.json');
for (const [path, entry] of Object.entries(packages)) {
  if (!path || entry.dev) continue;
  const { name, license } = read(path + '/package.json');
  assert.ok(
    ['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause'].includes(license) ||
      (name.startsWith('@syncfusion/ej2-') &&
        license === 'SEE LICENSE IN license' &&
        entry.version.startsWith('36.1.')),
    name + ' ' + license,
  );
  console.log(name, license);
}
