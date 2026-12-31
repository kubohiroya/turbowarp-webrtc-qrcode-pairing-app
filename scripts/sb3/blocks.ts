// SPDX-License-Identifier: MPL-2.0
/**
 * Writes Scratch scripts as text. `x` turns a formula into operator blocks, so that the calculation
 * of the game can be read here as well as in the editor.
 */
export interface Block {
  readonly opcode: string;
  readonly inputs?: Readonly<Record<string, Input>>;
  readonly fields?: Readonly<Record<string, string>>;
  readonly bodies?: readonly (readonly Block[])[];
  readonly mutation?: Readonly<Record<string, unknown>>;
  /** Fits into the pointed places. */
  readonly condition?: boolean;
  /** The menu that an input shows when nothing is dropped on it. */
  readonly shadow?: boolean;
}
export interface Named {
  readonly variable?: string;
  readonly list?: string;
  readonly message?: string;
}
export type Input = string | number | Block | Named;
type Json = Record<string, unknown>;

const isBlock = (value: Input): value is Block =>
  typeof value === 'object' && 'opcode' in value;

export const block = (
  opcode: string,
  inputs: Record<string, Input> = {},
  fields: Record<string, string> = {},
): Block => ({ opcode, inputs, fields });
export const condition = (
  opcode: string,
  inputs: Record<string, Input> = {},
): Block => ({ opcode, inputs, condition: true });
export const menu = (opcode: string, field: string, value: string): Block => ({
  opcode,
  fields: { [field]: value },
  shadow: true,
});

const BINARY: Readonly<Record<string, readonly [string, string, string]>> = {
  '+': ['operator_add', 'NUM1', 'NUM2'],
  '-': ['operator_subtract', 'NUM1', 'NUM2'],
  '*': ['operator_multiply', 'NUM1', 'NUM2'],
  '/': ['operator_divide', 'NUM1', 'NUM2'],
  '%': ['operator_mod', 'NUM1', 'NUM2'],
  '&': ['operator_join', 'STRING1', 'STRING2'],
  '<': ['operator_lt', 'OPERAND1', 'OPERAND2'],
  '>': ['operator_gt', 'OPERAND1', 'OPERAND2'],
  '=': ['operator_equals', 'OPERAND1', 'OPERAND2'],
  and: ['operator_and', 'OPERAND1', 'OPERAND2'],
  or: ['operator_or', 'OPERAND1', 'OPERAND2'],
};
const LEVELS = [
  ['or'],
  ['and'],
  ['<', '>', '='],
  ['&'],
  ['+', '-'],
  ['*', '/', '%'],
];
const YES_OR_NO = new Set(['<', '>', '=', 'and', 'or']);
const MATH = new Set(['abs', 'sqrt', 'floor', 'ceiling']);

/**
 * A formula: numbers, 'texts', names of variables, `#name` for a value handed to a definition, the
 * signs + - * / % & < > =, the words and, or, not, the functions abs, sqrt, floor, ceiling, and any
 * block put in with `${}`.
 */
export function x(
  texts: TemplateStringsArray,
  ...parts: readonly Input[]
): Input {
  const tokens: (string | { put: Input })[] = [];
  texts.forEach((text, index) => {
    tokens.push(
      ...(text.match(/'[^']*'|\d+(?:\.\d+)?|#?[\p{L}\p{N}_]+|\S/gu) ?? []),
    );
    const part = parts[index];
    if (part !== undefined) tokens.push({ put: part });
  });
  let at = 0;
  const take = (): string | { put: Input } => {
    const token = tokens[at++];
    if (token === undefined) throw new Error(`Unfinished: ${texts.join('…')}`);
    return token;
  };
  const expect = (wanted: string): void => {
    if (take() !== wanted) throw new Error(`No ${wanted}: ${texts.join('…')}`);
  };
  const level = (depth: number): Input => {
    const signs = LEVELS[depth];
    if (!signs) return single();
    let left = level(depth + 1);
    for (;;) {
      const sign = tokens[at];
      if (typeof sign !== 'string' || !signs.includes(sign)) return left;
      at += 1;
      const [opcode, first, second] = BINARY[sign] as (typeof BINARY)[string];
      const inputs = { [first]: left, [second]: level(depth + 1) };
      left = YES_OR_NO.has(sign)
        ? condition(opcode, inputs)
        : block(opcode, inputs);
    }
  };
  const single = (): Input => {
    const token = take();
    if (typeof token === 'object') return token.put;
    if (token === '(') {
      const inner = level(0);
      expect(')');
      return inner;
    }
    if (token === '-') {
      const value = single();
      return typeof value === 'number'
        ? -value
        : block('operator_subtract', { NUM1: 0, NUM2: value });
    }
    if (token === 'not')
      return condition('operator_not', { OPERAND: single() });
    if (MATH.has(token)) {
      expect('(');
      const inner = level(0);
      expect(')');
      return block('operator_mathop', { NUM: inner }, { OPERATOR: token });
    }
    if (token.startsWith("'")) return token.slice(1, -1);
    if (/^\d/.test(token)) return Number(token);
    if (token.startsWith('#'))
      return block(
        'argument_reporter_string_number',
        {},
        {
          VALUE: token.slice(1),
        },
      );
    if (!/^[\p{L}_]/u.test(token)) throw new Error(`Unexpected ${token}`);
    return { variable: token };
  };
  const whole = level(0);
  if (at !== tokens.length) throw new Error(`Left over: ${texts.join('…')}`);
  return whole;
}

export const when = (message: string): Block =>
  block('event_whenbroadcastreceived', {}, { BROADCAST_OPTION: message });
export const whenFlag = block('event_whenflagclicked');
export const whenClicked = block('event_whenthisspriteclicked');
export const set = (name: string, value: Input): Block =>
  block('data_setvariableto', { VALUE: value }, { VARIABLE: name });
export const change = (name: string, by: Input): Block =>
  block('data_changevariableby', { VALUE: by }, { VARIABLE: name });
export const add = (list: string, item: Input): Block =>
  block('data_addtolist', { ITEM: item }, { LIST: list });
export const clear = (list: string): Block =>
  block('data_deletealloflist', {}, { LIST: list });
export const item = (list: string, index: Input): Block =>
  block('data_itemoflist', { INDEX: index }, { LIST: list });
export const send = (message: string): Block =>
  block('event_broadcast', { BROADCAST_INPUT: { message } });
export const wait = (seconds: Input): Block =>
  block('control_wait', { DURATION: seconds });
export const go = (toX: Input, toY: Input): Block =>
  block('motion_gotoxy', { X: toX, Y: toY });
export const costume = (name: Input): Block =>
  block('looks_switchcostumeto', {
    COSTUME:
      typeof name === 'string' ? menu('looks_costume', 'COSTUME', name) : name,
  });
export const show = block('looks_show');
export const hide = block('looks_hide');
export const play = (name: string): Block =>
  block('sound_play', {
    SOUND_MENU: menu('sound_sounds_menu', 'SOUND_MENU', name),
  });
export const when_ = (test: Input, ...then: Block[]): Block => ({
  opcode: 'control_if',
  inputs: { CONDITION: test },
  bodies: [then],
});
export const either = (
  test: Input,
  then: readonly Block[],
  otherwise: readonly Block[],
): Block => ({
  opcode: 'control_if_else',
  inputs: { CONDITION: test },
  bodies: [then, otherwise],
});
export const repeat = (times: Input, ...body: Block[]): Block => ({
  opcode: 'control_repeat',
  inputs: { TIMES: times },
  bodies: [body],
});
export const until = (test: Input, ...body: Block[]): Block => ({
  opcode: 'control_repeat_until',
  inputs: { CONDITION: test },
  bodies: [body],
});
export const waitUntil = (test: Input): Block =>
  block('control_wait_until', { CONDITION: test });

/** Makes a definition and the block that calls it. `name` holds a %s for every value handed over. */
export function define(
  name: string,
  values: readonly string[],
  body: readonly Block[],
  atOnce = false,
): { script: readonly Block[]; call: (...given: Input[]) => Block } {
  if (name.split('%s').length - 1 !== values.length)
    throw new Error(`${name} does not fit its values`);
  const ids = values.map((value) => `${name}/${value}`);
  const common = {
    tagName: 'mutation',
    children: [],
    proccode: name,
    argumentids: JSON.stringify(ids),
    warp: String(atOnce),
  };
  const prototype: Block = {
    opcode: 'procedures_prototype',
    shadow: true,
    inputs: Object.fromEntries(
      values.map((value, index) => [
        ids[index],
        {
          ...block('argument_reporter_string_number', {}, { VALUE: value }),
          shadow: true,
        },
      ]),
    ),
    mutation: {
      ...common,
      argumentnames: JSON.stringify(values),
      argumentdefaults: JSON.stringify(values.map(() => '')),
    },
  };
  return {
    script: [
      block('procedures_definition', { custom_block: prototype }),
      ...body,
    ],
    call: (...given) => {
      if (given.length !== values.length)
        throw new Error(`${name} takes ${values.length} values`);
      return {
        opcode: 'procedures_call',
        inputs: Object.fromEntries(
          given.map((value, index) => [ids[index], value]),
        ),
        mutation: common,
      };
    },
  };
}

/** About how many rows a formula takes, as the editor breaks lines at `and` and `or`. */
const rows = (value: Input | undefined): number =>
  value === undefined || typeof value !== 'object' || !isBlock(value)
    ? 1
    : /^operator_(and|or)$/.test(value.opcode)
      ? Object.values(value.inputs ?? {}).reduce<number>(
          (sum, each) => sum + rows(each),
          0,
        )
      : Math.max(1, ...Object.values(value.inputs ?? {}).map(rows));
/** At least as high as the editor draws the blocks, so that scripts do not lie on each other. */
const heightOf = (blocks: readonly Block[]): number =>
  blocks.reduce(
    (sum, { inputs = {}, bodies }) =>
      sum +
      56 * Math.max(1, ...Object.values(inputs).map(rows)) +
      (bodies ?? []).reduce((all, body) => all + heightOf(body) + 48, 0),
    0,
  );

export interface Script {
  readonly blocks: readonly Block[];
  /** Tells the reader of the project what the script does. */
  readonly note?: string;
}

/** Turns scripts into the blocks and comments of one sprite. */
export function compile(
  scripts: readonly Script[],
  known: {
    variables: ReadonlySet<string>;
    lists: ReadonlySet<string>;
    messages: ReadonlySet<string>;
  },
): { blocks: Json; comments: Json } {
  const blocks: Json = {};
  const comments: Json = {};
  let count = 0;
  const check = (names: ReadonlySet<string>, name: string): string => {
    if (!names.has(name)) throw new Error(`Nothing is called ${name}`);
    return name;
  };
  const field = (name: string, value: string): (string | null)[] => {
    if (name === 'VARIABLE') check(known.variables, value);
    else if (name === 'LIST') check(known.lists, value);
    else if (name === 'BROADCAST_OPTION') check(known.messages, value);
    else return [value, null];
    return [value, value];
  };
  /** The editor refuses to show a sprite with a round block in a pointed place. */
  const pointed = (opcode: string, name: string): boolean =>
    name === 'CONDITION' || /^operator_(and|or|not)$/.test(opcode);
  const input = (value: Input, parent: string): unknown[] => {
    if (typeof value === 'number') return [1, [4, String(value)]];
    if (typeof value === 'string') return [1, [10, value]];
    if (!isBlock(value)) {
      const { variable, list, message } = value;
      if (message !== undefined)
        return [1, [11, check(known.messages, message), message]];
      const name = variable ?? list ?? '';
      check(variable === undefined ? known.lists : known.variables, name);
      return [3, [variable === undefined ? 13 : 12, name, name], [10, '']];
    }
    const id = write(value, parent);
    if (value.shadow) return [1, id];
    return value.condition ? [2, id] : [3, id, [10, '']];
  };
  const write = (source: Block, parent: string | null): string => {
    const id = `b${++count}`;
    const inputs: Json = {};
    const entry: Json = {
      opcode: source.opcode,
      next: null,
      parent,
      inputs,
      fields: Object.fromEntries(
        Object.entries(source.fields ?? {}).map(([name, value]) => [
          name,
          field(name, value),
        ]),
      ),
      shadow: source.shadow ?? false,
      topLevel: false,
    };
    if (source.mutation) entry.mutation = source.mutation;
    blocks[id] = entry;
    for (const [name, value] of Object.entries(source.inputs ?? {})) {
      const isCondition =
        typeof value === 'object' && 'condition' in value && !!value.condition;
      if (pointed(source.opcode, name) && !isCondition)
        throw new Error(`${source.opcode} needs a condition in ${name}`);
      inputs[name] = input(value, id);
    }
    (source.bodies ?? []).forEach((body, index) => {
      const first = stack(body, id);
      if (first) inputs[index ? 'SUBSTACK2' : 'SUBSTACK'] = [2, first];
    });
    return id;
  };
  const stack = (
    body: readonly Block[],
    parent: string | null,
  ): string | undefined => {
    let first: string | undefined;
    let before = parent;
    for (const each of body) {
      const id = write(each, before);
      if (first && before) (blocks[before] as Json).next = id;
      first ??= id;
      before = id;
    }
    return first;
  };
  let below = 40;
  scripts.forEach(({ blocks: body, note }, index) => {
    const id = stack(body, null);
    if (!id) return;
    const place = { x: 400, y: below };
    const noteHeight = note ? 60 + 24 * Math.ceil(note.length / 14) : 0;
    below += Math.max(heightOf(body), noteHeight) + 80;
    Object.assign(blocks[id] as Json, { topLevel: true, ...place });
    if (!note) return;
    const comment = `c${index}`;
    (blocks[id] as Json).comment = comment;
    comments[comment] = {
      blockId: id,
      // To the left of the script, where no block can cover it.
      x: 60,
      y: place.y,
      width: 260,
      height: noteHeight,
      minimized: false,
      text: note,
    };
  });
  return { blocks, comments };
}
