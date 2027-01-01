import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { featureFlags } from '../config/feature-flags.ts';
import * as place from '@kubohiroya/turbowarp-webrtc-qrcode-pairing/src/facing/place.ts';
import * as facing from '@kubohiroya/turbowarp-webrtc-qrcode-pairing/src/facing/protocol.ts';
import {
  createProject,
  FACING_CODE_SIDE,
  PHONE_BELOW,
  PHONE_WIDTH,
  READER_ADDRESS,
} from '../scripts/project.ts';
import { x } from '../scripts/sb3/blocks.ts';
import { FACE_ADDRESS, PEERS } from '../src/protocol.js';
import { projectLinks } from '../src/plus-links.js';

interface Entry {
  opcode: string;
  next: string | null;
  parent: string | null;
  inputs: Record<string, unknown[]>;
  fields: Record<string, [string, string | null]>;
  topLevel: boolean;
}
interface Target {
  name: string;
  blocks: Record<string, Entry>;
  costumes: { name: string; md5ext: string }[];
  sounds: { name: string; md5ext: string }[];
  variables: Record<string, [string, unknown]>;
}
const targetsOf = (first: '1' | 'A' | '向かい合わせ'): Target[] =>
  createProject({ first }).project['targets'] as Target[];
const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('air hockey made of blocks', () => {
  it('comes out the same every time', () => {
    expect(createProject({ first: '1' })).toEqual(
      createProject({ first: '1' }),
    );
    expect(featureFlags.experimentalRuntime).toBe(false);
  });

  it('differs between the projects only in the screen it begins with', () => {
    const one = targetsOf('1');
    for (const first of ['A', '向かい合わせ'] as const) {
      const other = targetsOf(first);
      const variable = other[0]?.variables['最初の画面'];
      expect(variable?.[1]).toBe(first);
      if (variable) variable[1] = '1';
      expect(other).toEqual(one);
    }
  });

  it('has blocks that hold together', () => {
    for (const { name, blocks } of targetsOf('1')) {
      for (const [id, { next, parent, inputs, topLevel }] of Object.entries(
        blocks,
      )) {
        const where = `${name} ${id}`;
        expect(topLevel, where).toBe(parent === null);
        if (next) expect(blocks[next]?.parent, where).toBe(id);
        for (const [, value] of Object.values(inputs))
          if (typeof value === 'string')
            expect(blocks[value]?.parent, where).toBe(id);
      }
    }
  });

  it('names only costumes, sounds and assets that exist', () => {
    const { project, assets } = createProject({ first: '1' });
    for (const target of project['targets'] as Target[]) {
      for (const { md5ext } of [...target.costumes, ...target.sounds])
        expect(assets.has(md5ext)).toBe(true);
      const costumes = target.costumes.map(({ name }) => name);
      const sounds = target.sounds.map(({ name }) => name);
      for (const { opcode, fields } of Object.values(target.blocks)) {
        if (opcode === 'looks_costume')
          expect(costumes).toContain(fields['COSTUME']?.[0]);
        if (opcode === 'sound_sounds_menu')
          expect(sounds).toContain(fields['SOUND_MENU']?.[0]);
      }
    }
  });

  // The extension gives a sprite its own costume back when the exchange is over, at a moment of its choosing.
  it('has nothing to flash up behind the codes of a connection', () => {
    const codes =
      targetsOf('向かい合わせ').find(({ name }) => name === 'QRコード')
        ?.blocks ?? {};
    for (const message of ['QRを見せる', '見張る']) {
      const hat = Object.values(codes).find(
        ({ opcode, fields }) =>
          opcode === 'event_whenbroadcastreceived' &&
          fields['BROADCAST_OPTION']?.[0] === message,
      );
      const first = codes[hat?.next ?? ''];
      expect(first?.opcode, message).toBe('looks_switchcostumeto');
      const menu = first?.inputs['COSTUME']?.[1];
      expect(codes[String(menu)]?.fields['COSTUME']?.[0]).toBe('empty');
    }
  });

  it('has every picture in both languages', () => {
    for (const { costumes } of targetsOf('1')) {
      const named = (language: string): string[] =>
        costumes
          .filter(({ name }) => name.startsWith(language))
          .map(({ name }) => name.slice(2));
      expect(named('en')).toEqual(named('ja'));
    }
  });

  it('computes a whole picture of the game before it is shown', () => {
    const blocks = targetsOf('1').flatMap((target) =>
      Object.values(target.blocks).map((block) => ({
        block,
        all: target.blocks,
      })),
    );
    const steps = blocks.filter(
      ({ block }) =>
        block.opcode === 'procedures_call' &&
        JSON.stringify(block).includes('240分の1秒進める'),
    );
    expect(steps).toHaveLength(1);
    // Outside of a block that runs at once, each turn of the loop would wait for the next picture.
    for (const { block, all } of steps) {
      let top = block;
      while (top.parent) top = all[top.parent] ?? { ...top, parent: null };
      expect(top.opcode).toBe('procedures_definition');
      const prototype = all[top.inputs['custom_block']?.[1] as string];
      expect(prototype).toHaveProperty('mutation.warp', 'true');
    }
  });

  // Two iPhones with their upper edges together offer to exchange contacts.
  it('turns everything on the table, and the place of the finger, together', () => {
    const targets = targetsOf('1');
    const backdrops = targets[0]?.costumes.map(({ name }) => name);
    for (const name of ['台1', '台2', '台1逆', '台2逆'])
      expect(backdrops).toContain(name);
    const uses = (blocks: Target['blocks'], entry?: Entry): boolean =>
      Object.values(entry?.inputs ?? {}).some(
        ([, value]) =>
          (Array.isArray(value) && value[1] === '上下') ||
          (typeof value === 'string' && uses(blocks, blocks[value])),
      );
    for (const name of [
      'パック',
      'マレット',
      '矢印',
      '得点（自分）',
      '得点（相手）',
      'カウント',
      'カード',
      'ボタン',
      '戻る',
      '上下を逆に',
    ]) {
      const blocks = targets.find((target) => target.name === name)?.blocks;
      if (!blocks) throw new Error(`No ${name}`);
      for (const opcode of ['motion_gotoxy', 'motion_pointindirection'])
        expect(
          Object.values(blocks).some(
            (entry) => entry.opcode === opcode && uses(blocks, entry),
          ),
          `${name} ${opcode}`,
        ).toBe(true);
    }
    const puck = targets.find(({ name }) => name === 'パック')?.blocks ?? {};
    for (const aim of ['狙いX', '狙いY'])
      expect(
        Object.values(puck).some(
          (entry) =>
            entry.opcode === 'data_setvariableto' &&
            entry.fields['VARIABLE']?.[0] === aim &&
            uses(puck, entry),
        ),
        aim,
      ).toBe(true);
  });

  it('moves in step with the display', () => {
    const { targets } = createProject({ first: '1' }).project as {
      targets: { comments: Record<string, { text: string }> }[];
    };
    expect(targets[0]?.comments['config']?.text).toContain('"framerate":0');
  });

  it('shows its codes no finer than the page does', () => {
    expect(read('rear/index.html')).toContain('<option value="10" selected');
    // Face to face, both begin with the same and find out by themselves how fine the codes may be.
    expect(read('face/index.html')).toContain('<option value="0" selected');
    expect(facing.FINENESS[0]).toMatchObject({ version: 10, level: 'M' });
    expect(
      read(
        'node_modules/@kubohiroya/turbowarp-webrtc-qrcode-pairing/README.md',
      ),
    ).toContain('offerMaxVersion: 10, answerMaxVersion: 10');
  });

  // Node.js builds the project, and does not run TypeScript from a package.
  it('has the same numbers as the extension', () => {
    expect({ PEERS, FACING_CODE_SIDE, PHONE_BELOW, PHONE_WIDTH }).toEqual({
      PEERS: facing.PEERS,
      FACING_CODE_SIDE: facing.FACING_CODE_SIDE,
      PHONE_BELOW: place.PHONE_BELOW,
      PHONE_WIDTH: place.PHONE_WIDTH,
    });
  });

  // While they face each other, the picture is named after what the extension tells.
  it('has a picture for every state of two devices facing each other', () => {
    const costumes = targetsOf('向かい合わせ')
      .find(({ name }) => name === 'ようす')
      ?.costumes.map(({ name }) => name);
    for (const state of [
      'searching',
      'lost',
      'seen',
      'facing',
      'ready',
      'exchanging',
      'connecting',
      'connected',
    ])
      expect(costumes).toContain(`ja-${state}`);
  });

  it('uses a block of every extension, as others are not loaded', () => {
    const used = targetsOf('1').flatMap(({ blocks }) =>
      Object.values(blocks).map(({ opcode }) => opcode.split('_')[0]),
    );
    const { extensions } = createProject({ first: '1' }).project as {
      extensions: string[];
    };
    for (const extension of extensions) expect(used).toContain(extension);
  });

  // A block with a missing input runs all the same, on a camera called "undefined" for example.
  it('gives the blocks of the extensions all their inputs', () => {
    const needed = new Map<string, string[]>();
    for (const slug of [
      'turbowarp-webrtc',
      'turbowarp-camera-source',
      'turbowarp-zxing',
      'turbowarp-webrtc-qrcode-pairing',
    ]) {
      const manifest = JSON.parse(
        read(`node_modules/@kubohiroya/${slug}/dist/extension-manifest.json`),
      ) as {
        id: string;
        blocks: { opcode: string; arguments: { id: string }[] }[];
      };
      for (const { opcode, arguments: names } of manifest.blocks)
        needed.set(
          `${manifest.id}_${opcode}`,
          names.map(({ id }) => id).sort(),
        );
    }
    const wrong = targetsOf('1').flatMap(({ blocks }) =>
      Object.values(blocks)
        .filter(({ opcode }) => /^kubohiroya(?!.*_menu_)/u.test(opcode))
        .filter(
          ({ opcode, inputs }) =>
            Object.keys(inputs).sort().join() !== needed.get(opcode)?.join(),
        )
        .map(
          ({ opcode, inputs }) => `${opcode} (${Object.keys(inputs).join()})`,
        ),
    );
    expect(wrong).toEqual([]);
  });

  // The number is drawn over the stage. Face to face, it hid a corner of the code from the other device.
  it('shows the number of codes read only where no other device reads the screen', () => {
    for (const { blocks } of targetsOf('向かい合わせ'))
      for (const { opcode, parent } of Object.values(blocks)) {
        if (opcode !== 'data_showvariable') continue;
        const around = blocks[parent ?? ''];
        expect(around?.opcode).toBe('control_if');
        const screens: string[] = [];
        const collect = (input: unknown): void => {
          if (Array.isArray(input)) {
            if (input[0] === 10 && input[1]) screens.push(String(input[1]));
            input.forEach(collect);
          } else if (typeof input === 'string' && blocks[input])
            Object.values(blocks[input].inputs).forEach(collect);
        };
        collect(around?.inputs['CONDITION']);
        expect(screens.sort()).toEqual(['3', 'A']);
      }
  });

  // Without a size, most browsers give 640 by 480, in which the codes of a connection cannot be read.
  it('asks for a camera picture large enough for the codes', () => {
    const { play, edit } = projectLinks(
      'air-hockey-face',
      'https://example.org/',
    );
    for (const address of [play, edit]) {
      const values = new URL(address).searchParams;
      expect(values.get('cameraWidth')).toBe('1280');
      expect(values.get('cameraHeight')).toBe('720');
    }
    const opcodes = targetsOf('向かい合わせ').flatMap(({ blocks }) =>
      Object.values(blocks).map(({ opcode }) => opcode),
    );
    expect(opcodes).toContain(
      'kubohiroyacamerasource_startRequestedSharedCamera',
    );
  });

  it('follows the silent mode of the device before anything can be heard', () => {
    const blocks = targetsOf('1')[0]?.blocks ?? {};
    const quiet = Object.values(blocks).filter(
      ({ opcode }) => opcode === 'kubohiroyacamerasource_followSilentSwitch',
    );
    expect(quiet).toHaveLength(1);
    expect(blocks[quiet[0]?.parent ?? '']?.opcode).toBe(
      'event_whenflagclicked',
    );
  });

  it('is opened by the addresses in its QR codes', () => {
    const root =
      'https://kubohiroya.github.io/turbowarp-webrtc-qrcode-pairing-app/';
    for (const [address, project] of [
      [READER_ADDRESS, 'air-hockey-reader'],
      [FACE_ADDRESS, 'air-hockey-face'],
    ] as const) {
      const page = `${address.slice(root.length)}index.html`;
      expect(existsSync(new URL(`../${page}`, import.meta.url))).toBe(true);
      expect(read(page)).toContain(`data-project="${project}"`);
      expect(read('scripts/generate-source.ts')).toContain(`'${project}'`);
      expect(projectLinks(project, root).download).toBe(
        `${root}downloads/${project}.sb3`,
      );
    }
  });

  // The digests of the catalog of TurboWarp Plus, which its editor trusts without asking.
  it.each([
    [
      'turbowarp-zxing/dist/zxing.js',
      '105d83055a1e8cf5356994c7ce00474839b67abd9f9dfe7e1b359cc10235ab70',
    ],
  ])('embeds the published build of %s', (path, digest) => {
    const code = readFileSync(
      new URL(`../node_modules/@kubohiroya/${path}`, import.meta.url),
    );
    expect(createHash('sha256').update(code).digest('hex')).toBe(digest);
  });
});

describe('formulas', () => {
  it('follows the usual order of the signs', () => {
    expect(x`1 + 2 * 速さ`).toEqual({
      opcode: 'operator_add',
      inputs: {
        NUM1: 1,
        NUM2: {
          opcode: 'operator_multiply',
          inputs: { NUM1: 2, NUM2: { variable: '速さ' } },
          fields: {},
        },
      },
      fields: {},
    });
    expect(() => x`1 +`).toThrow();
    expect(() => x`(1 + 2`).toThrow();
  });
});
