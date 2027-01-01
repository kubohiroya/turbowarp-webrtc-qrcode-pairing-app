// SPDX-License-Identifier: MPL-2.0
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createProject, type Variant } from './project.ts';

const root = new URL('../', import.meta.url);
/** The projects differ in the screen they begin with, and in nothing else. */
export const VARIANTS: Readonly<Record<string, Variant>> = {
  'air-hockey': { first: '1' },
  'air-hockey-reader': { first: 'A' },
  'air-hockey-face': { first: '向かい合わせ' },
};
/**
 * The published builds, unchanged, in the order in which they need each other. TurboWarp Plus Editor
 * trusts them by the digests in its catalog. The last one is the build of the pairing extension that
 * brings its blocks without a flag from outside.
 */
const EXTENSIONS = [
  ['kubohiroyawebrtc', 'turbowarp-webrtc', 'turbowarp-webrtc.js'],
  ['kubohiroyacamerasource', 'turbowarp-camera-source', 'camera-source.js'],
  ['kubohiroyazxing', 'turbowarp-zxing', 'zxing.js'],
  ['kubohiroyaqrdisplay', 'turbowarp-qr-display', 'qr-display.js'],
  [
    'kubohiroyawebrtcqrcodepairing',
    'turbowarp-webrtc-qrcode-pairing',
    'webrtc-qrcode-pairing.startup-flags.js',
  ],
] as const;

/** From the gallery of TurboWarp, which TurboWarp loads from there. They are not copied into the project. */
const GALLERY = {
  lmsTempVars2: 'https://extensions.turbowarp.org/Lily/TempVariables2.js',
  pwldevvibration: 'https://extensions.turbowarp.org/PwLDev/vibration.js',
  cubesterWindowControls:
    'https://extensions.turbowarp.org/CubesterYT/WindowControls.js',
  runtimeoptions: 'https://extensions.turbowarp.org/runtime-options.js',
  navigatorinfo: 'https://extensions.turbowarp.org/navigator.js',
  strings: 'https://extensions.turbowarp.org/text.js',
} as const;

const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';

export async function generateSource(name: string): Promise<string> {
  const variant = VARIANTS[name];
  if (!variant) throw new Error(`No variant ${name}`);
  const { project, assets } = createProject(variant);
  const files = new Map<string, string | Buffer>();
  const embedded = [];
  for (const [id, slug, file] of EXTENSIONS) {
    const folder = new URL(`node_modules/@kubohiroya/${slug}/`, root);
    const code = await readFile(new URL(`dist/${file}`, folder));
    const { version } = JSON.parse(
      await readFile(new URL('package.json', folder), 'utf8'),
    ) as { version: string };
    const path = `extensions/${id}.js`;
    files.set(path, code);
    embedded.push({
      id,
      path,
      mediaType: 'application/javascript',
      parameters: [],
      encoding: 'base64',
      source: {
        provider: 'npm',
        package: `@kubohiroya/${slug}`,
        version,
        artifact: `dist/${file}`,
        integrity: `sha256-${createHash('sha256').update(code).digest('base64')}`,
      },
    });
  }
  files.set(
    'project.source.json',
    json({
      ...project,
      extensionURLs: {
        ...GALLERY,
        ...Object.fromEntries(
          embedded.map(({ id, path }) => [id, `embedded-extension:${path}`]),
        ),
      },
    }),
  );
  files.set(
    'embedded-extensions.json',
    json({ formatVersion: 1, extensions: embedded }),
  );
  files.set(
    'sb3-source.json',
    json({
      formatVersion: 1,
      project: 'project.source.json',
      embeddedExtensions: 'embedded-extensions.json',
      assetsDirectory: 'assets',
      archiveEntries: ['project.json', ...assets.keys()],
    }),
  );
  for (const [asset, data] of assets) files.set(`assets/${asset}`, data);

  // The directory is build output, not source. Starting from an empty one means that a file of an
  // earlier build cannot survive into the SB3.
  const directory = `apps/main/source/${name}`;
  await rm(new URL(`${directory}/`, root), { recursive: true, force: true });
  for (const [path, contents] of files) {
    const url = new URL(`${directory}/${path}`, root);
    await mkdir(new URL('.', url), { recursive: true });
    await writeFile(url, contents);
  }
  return directory;
}
