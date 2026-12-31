// SPDX-License-Identifier: MPL-2.0
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { generateSource, VARIANTS } from './generate-source.ts';

const toolchain = (...args: string[]): void => {
  execFileSync('pnpm', ['exec', 'sb3-toolchain', ...args], {
    stdio: 'inherit',
  });
};
const downloads = 'public/downloads';
// Neither the sources nor the results are tracked: both are made here, every time.
await rm(downloads, { recursive: true, force: true });
await rm('apps/main/source', { recursive: true, force: true });
await mkdir(downloads, { recursive: true });
const files = [];
for (const name of Object.keys(VARIANTS)) {
  const source = await generateSource(name);
  const file = `${name}.sb3`;
  toolchain('check', source);
  toolchain('build', source, '--output', `${downloads}/${file}`, '--yes');
  const sha256 = createHash('sha256')
    .update(await readFile(`${downloads}/${file}`))
    .digest('hex');
  files.push({ file, sha256 });
}
await writeFile(
  `${downloads}/release.json`,
  JSON.stringify({ files }, null, 2) + '\n',
);
