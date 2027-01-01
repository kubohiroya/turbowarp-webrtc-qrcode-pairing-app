// SPDX-License-Identifier: MPL-2.0
/**
 * Air hockey on two devices, made of Scratch blocks. It is the same game as on the page (src/), with
 * the same screens on the way to it. The QR codes and the connection are the work of the extensions.
 */
import { createHash } from 'node:crypto';
import { PHONE_BELOW, PHONE_WIDTH } from '../src/code-place.ts';
import {
  BOUNCE,
  GLIDE,
  GOAL,
  LENGTH,
  MALLET,
  MALLET_SPEED,
  MAX_SPEED,
  PUCK,
  SLOW,
  STEP,
  STUCK_SECONDS,
  TO_WIN,
  WIDTH,
} from '../src/hockey.ts';
import type { Device } from '../src/two-devices.ts';
import * as art from './sb3/art.ts';
import {
  add,
  block,
  change,
  clear,
  compile,
  condition,
  costume,
  define,
  either,
  go,
  hide,
  item,
  menu,
  play,
  repeat,
  send,
  set,
  show,
  until,
  wait,
  waitUntil,
  when,
  when_ as given,
  whenClicked,
  whenFlag,
  x,
  type Block,
  type Input,
  type Script,
} from './sb3/blocks.ts';
import { connectedNotes } from '../src/notes.ts';
import { ROUND_SECONDS } from '../src/shepard.ts';
import { GONE_MS, START_MS } from '../src/sight.ts';
import {
  CHIME,
  CHORD_PATIENCE_MS,
  FACE_ADDRESS,
  FACING,
  FILLING,
  CALL_MS,
  FINE_STALL_MS,
  FINENESS,
  GAME,
  GIVE_UP_MS,
  KEEP_MS,
  MARKS_EACH,
  LOST_MS,
  PAGE_FACE_ADDRESS,
  PEERS,
  PROBE_MS,
  READY,
  STALL_MS,
  TURN_MS,
} from '../src/protocol.ts';
import { shepard, wav, type Tone } from './sb3/sounds.ts';
import { LANGUAGES, words, type Language } from './sb3/words.ts';

export interface Variant {
  /** Where the device begins: 1 shows its code first, A reads first, and the last one faces an equal. */
  readonly first: '1' | 'A' | '向かい合わせ';
}
/** What the code on screen 1 opens: the variant that begins with screen A. */
export const READER_ADDRESS =
  'https://kubohiroya.github.io/turbowarp-webrtc-qrcode-pairing-app/plus/a/';

/** Seconds without the other code after which it is out of sight, and after which connecting is given up. */
const GONE = GONE_MS / 1000;
const LOST = LOST_MS / 1000;
const GIVE_UP = GIVE_UP_MS / 1000;

const PAIRING = 'kubohiroyawebrtcqrcodepairing';
const WEBRTC = 'kubohiroyawebrtc';
const CAMERA = 'kubohiroyacamerasource';
const ZXING = 'kubohiroyazxing';
const DISPLAY = 'kubohiroyaqrdisplay';
const VIBRATION = 'pwldevvibration';
const TEMPORARY = 'lmsTempVars2';
const WINDOW = 'cubesterWindowControls';
const RUNTIME = 'runtimeoptions';
const TEXT = 'strings';
const NAVIGATOR = 'navigatorinfo';
/** What the ZXing blocks write for the control characters from 0 on, in < and >, and for 127. */
const CONTROLS =
  'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US DEL';

/** Face to face, the stage takes the shape of the window: this high, and at most this wide. */
const TALL = 720;
const WIDEST = 1600;
/** From this width on, the code is larger with the texts beside it than with the texts below it. */
const BESIDE = 1172;
/** What the browser and the player take from the height of the window, in pixels: on a computer, and on a phone. The blocks only know the outer height, so these are estimates. */
const ABOVE_STAGE = { wide: 135, tall: 230 } as const;
const CODE_SIZE = { least: 10, most: 100, step: 10 } as const;

// The blocks of the extensions.
const session = { SESSION: x`セッション` };
const pairing = (opcode: string, inputs: Record<string, Input> = session) =>
  block(`${PAIRING}_${opcode}`, inputs);
const rtc = (opcode: string, inputs: Record<string, Input> = {}) =>
  block(`${WEBRTC}_${opcode}`, inputs);
/** Something about the game, to the other device. */
const say = (words: Input): Block =>
  rtc('broadcastNetworkMessage', {
    MESSAGE: GAME,
    PAYLOAD: words,
    CHANNEL: GAME,
    PEER: '*',
  });
const theCamera = { CAMERA_ID: 'default' };
const camera = (opcode: string, inputs: Record<string, Input> = {}) =>
  block(`${CAMERA}_${opcode}`, { ...theCamera, ...inputs });
const anyCamera = (opcode: string, inputs: Record<string, Input> = {}) =>
  block(`${CAMERA}_${opcode}`, inputs);
/** Seconds of vibration and of rest, one after the other. */
const buzz = (pattern: string): Block =>
  block(`${VIBRATION}_startPattern`, { PATTERN: pattern });
const contains = (whole: Input, part: Input) =>
  condition('operator_contains', { STRING1: whole, STRING2: part });

const VARIABLES: Readonly<Record<string, string | number>> = {
  最初の画面: '1',
  画面: '1',
  言語: 'ja',
  // Pairing.
  セッション: 'show',
  役: 1,
  読み取り: '',
  読んだ枚数: 0,
  カメラ番号: 0,
  カメラを替えた: 0,
  読み終わった: 0,
  期限: 0,
  // Two devices face to face. A number tells them apart.
  自分の番号: 0,
  相手の番号: 0,
  見える: 0,
  見られている: 0,
  用意: 0,
  見えた時刻: 0,
  両方の時刻: 0,
  次の合図: 0,
  // When this device started, and whether the other one is called, as it has not.
  始めた時刻: 0,
  呼ぶ: 0,
  見せている: '',
  読めた番号: 0,
  読めた宛先: 0,
  読めた状態: 0,
  読めた印: '',
  // Which codes were read, seven to a character: by this device, and by the other one. Then the same with a 1 or a 0 for each.
  読んだ印: '',
  相手が読んだ印: '',
  相手が読んだ番号: '',
  // How fine the codes may be, as an index of FINENESS: of the code read just now, of the other
  // device's codes that this one could read, and of the own codes that the other one could read.
  読めた段階: 0,
  相手の細かさ: 0,
  通じた細かさ: 0,
  返された細かさ: 0,
  拍: 0,
  値: 0,
  名前: '',
  名前の番号: 0,
  長さ: 0,
  印の時刻: 0,
  見せる番号: 0,
  見せた番号: 0,
  見せ直す: 0,
  印の番: 0,
  分け直す: 0,
  替える時刻: 0,
  // How the codes stand on the stage.
  ステージの幅: art.STAGE.width,
  ステージの高さ: art.STAGE.height,
  文字のX: 0,
  文字のY: 0,
  上のボタンのY: 249,
  QRの左: 0,
  QRの右: 0,
  QRの上: 0,
  QRの下: 0,
  QRの最大: art.CODE,
  QRの大きさ: 100,
  QRのX: 0,
  QRのY: 82,
  QRの幅: art.CODE,
  QRの大きさを変えた: 0,
  QRを動かした: 0,
  ずれX: 0,
  ずれY: 0,
  // The game. -1 is a table upside down.
  上下: 1,
  和音の合図: 0,
  カード: '',
  相手: '',
  遅れ: 0,
  回: 0,
  自分の点: 0,
  相手の点: 0,
  持っている: 0,
  動いている: 0,
  パックX: 50,
  パックY: 75,
  パックvx: 0,
  パックvy: 0,
  マレットX: 50,
  マレットY: 120,
  マレットvx: 0,
  マレットvy: 0,
  狙いX: 50,
  狙いY: 120,
  前の時刻: 0,
  余り: 0,
  送ってから: 0,
  止まりかけ: 0,
  // For the calculation in between.
  dx: 0,
  dy: 0,
  距離: 0,
  割合: 0,
  近づく速さ: 0,
  速さ: 0,
  枠の色: 'gray',
  番号: 0,
  語: '',
  文字: '',
  空白の数: 0,
};
const LISTS = ['受信'];
const MESSAGES = [
  '画面が変わった',
  'QRを見せる',
  '並べる',
  '読み取りを見守る',
  '台を出す',
  '数える',
  'カードが変わった',
  '台を回す',
  '見張る',
  '枠を光らせる',
];

const openScreen = (name: Input): Block[] => [
  set('画面', name),
  send('画面が変わった'),
];
const showCard = (name: string): Block[] => [
  set('カード', name),
  send('カードが変わった'),
];
const pointing = (direction: Input): Block =>
  block('motion_pointindirection', { DIRECTION: direction });
/** To a place on the table, which may be upside down. */
const onTable = (toX: Input, toY: Input): Block[] => [
  go(x`${toX} * 上下`, x`${toY} * 上下`),
  pointing(x`90 * 上下`),
];
const timer = block('sensing_timer');
const cameraRuns = condition(`${CAMERA}_isCameraRunning`, theCamera);
const showPreview = camera('showCameraPreview', {
  PREVIEW_FLIP: menu(`${CAMERA}_menu_flips`, 'flips', 'none'),
});
/** A camera that runs keeps running whatever device is asked for, so it is stopped first. */
const turnCamera: Block[] = [
  camera('stopSharedCamera'),
  camera('startSharedCamera', {
    DEVICE_ID: anyCamera('cameraDeviceIdAt', { INDEX: x`カメラ番号` }),
  }),
  given(x`not ${cameraRuns}`, camera('startRequestedSharedCamera')),
];
const isScreen = (...names: string[]): Input =>
  names
    .map((name) => x`画面 = ${name}`)
    .reduce((one, other) => x`${one} or ${other}`);

const facingScreens = isScreen('合わせる', 'つなぐ');
/** `=` does not tell capitals from small letters. */
const identical = (one: Input, other: Input): Input =>
  condition(`${TEXT}_identical`, { OPERAND1: one, OPERAND2: other });
/** Moves a sprite along with the texts while the stage has the shape of the window. */
const alongTexts = (toX: Input, toY: Input): Script => ({
  blocks: [when('並べる'), given(facingScreens, go(toX, toY))],
});

// ---------------------------------------------------------------- Stage: from screen to screen

function stageScripts(): Script[] {
  const tidy = define(
    '片づける',
    [],
    [
      pairing('cancelPairing', { SESSION: 'show' }),
      pairing('cancelPairing', { SESSION: 'read' }),
      rtc('closePeer', { PEER: PEERS.show }),
      rtc('closePeer', { PEER: PEERS.read }),
      rtc('clearMessages'),
      camera('hideCameraPreview'),
      camera('stopSharedCamera'),
      set('動いている', 0),
      set('回', 0),
    ],
  );
  const startCamera = define(
    '名前に %s か %s とあるカメラを始める',
    ['英語', '日本語'],
    [
      // In the size that the address of the page asks for.
      camera('startRequestedSharedCamera'),
      anyCamera('refreshCameraDevices'),
      set('カメラ番号', 0),
      set('番号', 1),
      repeat(
        anyCamera('cameraDeviceCount'),
        given(
          x`カメラ番号 = 0 and (${contains(anyCamera('cameraDeviceLabelAt', { INDEX: x`番号` }), x`#英語`)} or ${contains(anyCamera('cameraDeviceLabelAt', { INDEX: x`番号` }), x`#日本語`)})`,
          set('カメラ番号', x`番号`),
        ),
        change('番号', 1),
      ),
      given(
        x`${cameraRuns} and カメラ番号 > 0 and not (${anyCamera('cameraDeviceIdAt', { INDEX: x`カメラ番号` })} = ${camera('cameraDeviceIdReporter')})`,
        ...turnCamera,
      ),
      given(x`not ${cameraRuns}`, ...openScreen('失敗')),
    ],
  );
  const startRearCamera = [
    startCamera.call('back', '背面'),
    given(cameraRuns, showPreview),
  ];
  const { width, height } = art.STAGE;
  const windowW = block(`${WINDOW}_windowW`);
  const windowH = block(`${WINDOW}_windowH`);
  const layOut = define(
    '画面の形に合わせて並べる',
    [],
    [
      set('ステージの幅', width),
      set('ステージの高さ', height),
      set('文字のX', 0),
      set('文字のY', 0),
      set('上のボタンのY', 249),
      set('QRの左', -180),
      set('QRの右', 144),
      set('QRの上', 226),
      set('QRの下', -62),
      given(
        facingScreens,
        set('ステージの高さ', TALL),
        set(
          'ステージの幅',
          x`floor(${windowW} / (${windowH} - ${ABOVE_STAGE.wide}) * ${TALL})`,
        ),
        given(x`ステージの幅 > ${WIDEST}`, set('ステージの幅', WIDEST)),
        given(x`ステージの幅 < ${width}`, set('ステージの幅', width)),
        given(
          x`ステージの幅 = ${width}`,
          set(
            'ステージの高さ',
            x`floor((${windowH} - ${ABOVE_STAGE.tall}) / ${windowW} * ${width})`,
          ),
          given(x`ステージの高さ < ${height}`, set('ステージの高さ', height)),
          given(x`ステージの高さ > ${TALL}`, set('ステージの高さ', TALL)),
        ),
        set('文字のY', x`(${height} - ステージの高さ) / 2`),
        // At the top, close to the camera, with nothing above it but the frame that lights up.
        set('QRの上', x`ステージの高さ / 2 - ${art.EDGE}`),
        either(
          x`ステージの幅 < ${BESIDE}`,
          [
            set('上のボタンのY', x`文字のY - 42`),
            set('QRの左', x`${art.EDGE} - ステージの幅 / 2`),
            set('QRの下', x`文字のY - 21`),
          ],
          [
            set('文字のX', x`${width / 2} - ステージの幅 / 2`),
            set('上のボタンのY', x`ステージの高さ / 2 - 21`),
            set('QRの左', x`文字のX + 172`),
            set('QRの下', x`${art.EDGE} - ステージの高さ / 2`),
          ],
        ),
        set('QRの右', x`0 - QRの左`),
      ),
      set('QRの最大', x`QRの右 - QRの左`),
      given(x`QRの上 - QRの下 < QRの最大`, set('QRの最大', x`QRの上 - QRの下`)),
      given(
        x`QRの大きさを変えた = 0`,
        set('QRの大きさ', CODE_SIZE.most),
        given(
          x`${facingScreens} and not (${windowW} < ${PHONE_BELOW})`,
          set(
            'QRの大きさ',
            x`${PHONE_WIDTH * 100} * ステージの高さ / (${windowH} - ${ABOVE_STAGE.wide}) / QRの最大`,
          ),
        ),
      ),
      given(x`QRを動かした = 0`, set('QRのX', 0), set('QRのY', x`QRの上`)),
      given(
        x`not (${block(`${RUNTIME}_getDimension`, { dimension: menu(`${RUNTIME}_menu_dimension`, 'dimension', 'width') })} = ステージの幅 and ${block(`${RUNTIME}_getDimension`, { dimension: menu(`${RUNTIME}_menu_dimension`, 'dimension', 'height') })} = ステージの高さ)`,
        block(`${RUNTIME}_setDimensions`, {
          width: x`ステージの幅`,
          height: x`ステージの高さ`,
        }),
      ),
      send('並べる'),
    ],
    true,
  );
  const read = define(
    '相手のQRコードを読む',
    [],
    [
      set('読んだ枚数', 0),
      send('読み取りを見守る'),
      set('読み終わった', 0),
      // Another camera ends the scan, which then has to begin again.
      until(
        x`読み終わった = 1`,
        waitUntil(cameraRuns),
        set('カメラを替えた', 0),
        pairing('scanPairingQrFromCamera', { ...session, ...theCamera }),
        given(x`カメラを替えた = 0`, set('読み終わった', 1)),
      ),
    ],
  );
  const connected = condition(`${PAIRING}_isPairingConnected`, session);
  const waitForOther = define(
    'つながるのを待つ 最長 %s 秒',
    ['秒'],
    [
      set('期限', x`${timer} + #秒`),
      waitUntil(
        x`${connected} or ${pairing('pairingPhase')} = 'failed' or ${pairing('pairingPhase')} = 'expired' or ${timer} > 期限`,
      ),
      either(
        connected,
        [
          camera('hideCameraPreview'),
          camera('stopSharedCamera'),
          set('相手', pairing('pairingRemotePeer')),
          set('和音の合図', 0),
          ...openScreen('台'),
          ...showCard('はじめ'),
        ],
        openScreen('失敗'),
      ),
    ],
  );
  const startSession = (name: string, role: number, start: Block): Block[] => [
    set('セッション', name),
    set('役', role),
    // What is left of the last match is not an answer to this one.
    rtc('clearMessages'),
    either(
      contains(pairing('pairingSessions', {}), name),
      [pairing('retryPairing')],
      [start],
    ),
  ];
  // The pairing blocks keep every session until the project is closed, and no more than eight,
  // so the names are always the same two.
  const offer = startSession(
    'show',
    1,
    pairing('startOfferPairing', {
      SESSION: 'show',
      LOCAL_PEER: PEERS.show,
      REMOTE_PEER: PEERS.read,
    }),
  );
  const answer = startSession(
    'read',
    2,
    pairing('startAnswerPairing', {
      SESSION: 'read',
      LOCAL_PEER: PEERS.read,
    }),
  );
  const backdrop = (name: Input): Block =>
    block('looks_switchbackdropto', {
      BACKDROP:
        typeof name === 'string'
          ? menu('looks_backdrops', 'BACKDROP', name)
          : name,
    });
  return [
    {
      note: '見る人のことばに合わせて、日本語か英語の絵を選びます。',
      blocks: [
        whenFlag,
        // While a camera is in use, Safari may play sounds although the device is set to silent.
        anyCamera('followSilentSwitch'),
        set(
          '自分の番号',
          block('operator_random', { FROM: 100000, TO: 999999 }),
        ),
        set('QRの大きさ', CODE_SIZE.most),
        set('QRの大きさを変えた', 0),
        set('QRを動かした', 0),
        set('上下', 1),
        given(x`${block(`${NAVIGATOR}_getOS`)} = 'iOS'`, set('上下', -1)),
        set('言語', 'en'),
        given(
          x`${contains(block('translate_getViewerLanguage'), 'ja')} or ${contains(block('translate_getViewerLanguage'), '日本')}`,
          set('言語', 'ja'),
        ),
        ...openScreen(x`最初の画面`),
      ],
    },
    {
      note: 'デバイス1は画面①②③、デバイス2は画面A・Bの順に進みます。QRコードを作る・読む・つなぐのは、機能拡張のブロックです。',
      blocks: [
        when('画面が変わった'),
        backdrop('白'),
        layOut.call(),
        block('data_hidevariable', {}, { VARIABLE: '読み取り' }),
        given(
          isScreen('1', '2', 'A', '向かい合わせ', '合わせる', '失敗'),
          tidy.call(),
        ),
        given(isScreen('2'), ...offer, send('QRを見せる')),
        given(
          isScreen('3'),
          ...startRearCamera,
          given(cameraRuns, read.call(), waitForOther.call(30)),
        ),
        given(
          isScreen('A'),
          ...answer,
          ...startRearCamera,
          given(
            cameraRuns,
            read.call(),
            waitUntil(
              x`${pairing('pairingQrPartCount')} > 0 or ${pairing('pairingPhase')} = 'failed'`,
            ),
            ...openScreen('B'),
          ),
        ),
        given(
          isScreen('B'),
          camera('hideCameraPreview'),
          camera('stopSharedCamera'),
          send('QRを見せる'),
          waitForOther.call(600),
        ),
        given(
          isScreen('合わせる'),
          set('相手の番号', 0),
          set('見える', 0),
          set('相手の細かさ', 0),
          set('通じた細かさ', 0),
          set('見られている', 0),
          set('用意', 0),
          set('次の合図', 0),
          startCamera.call('front', '前面'),
          given(cameraRuns, send('見張る')),
        ),
        given(
          isScreen('つなぐ'),
          set('見せる番号', 0),
          set('相手が読んだ印', ''),
          set('相手が読んだ番号', ''),
          either(
            x`自分の番号 > 相手の番号`,
            [...offer, send('QRを見せる'), read.call(), waitForOther.call(30)],
            [...answer, read.call(), send('QRを見せる'), waitForOther.call(60)],
          ),
        ),
        given(isScreen('台'), send('台を回す'), send('台を出す')),
      ],
    },
    {
      note: '台を、上下が1なら真ん中の線を上に、-1なら下にして見せます。iPhoneでは-1で始めます。上の辺どうしを近づけると、連絡先を交換する機能（NameDrop）が動くためです。',
      blocks: [
        when('台を回す'),
        given(
          isScreen('台'),
          either(
            x`上下 = 1`,
            [backdrop(x`'台' & 役`)],
            [backdrop(x`'台' & 役 & '逆'`)],
          ),
        ),
      ],
    },
    { blocks: tidy.script, note: '接続とカメラを、始める前の状態に戻します。' },
    {
      blocks: startCamera.script,
      note: '名前に「back」や「背面」などとあるカメラを選びます。なければ、ブラウザーが選んだカメラを使います。',
    },
    {
      blocks: layOut.script,
      note: '向かい合わせの間は、ステージをブラウザーの画面の形に広げ、QRコードを左右の中央に、上端に揃えて見せます。スマートフォンより大きい画面では、近づけたまま互いに読めるように、スマートフォンの幅とほぼ同じ大きさで始めます。説明は、横長の画面では左に、縦長の画面では下に置きます。',
    },
    { blocks: read.script },
    {
      note: 'QRコードを1枚読むたびに、枚数を書き換え、音と振動で知らせます。',
      blocks: [
        when('読み取りを見守る'),
        set('読み取り', 0),
        // Face to face, it would hide a corner of the code that the other device reads.
        given(
          isScreen('3', 'A'),
          block('data_showvariable', {}, { VARIABLE: '読み取り' }),
        ),
        until(
          x`not (${isScreen('3', 'A', 'つなぐ')})`,
          given(
            x`${pairing('pairingReceivedParts')} > 読んだ枚数`,
            set('読んだ枚数', pairing('pairingReceivedParts')),
            set(
              '読み取り',
              x`読んだ枚数 & ' / ' & ${pairing('pairingRequiredParts')}`,
            ),
            given(
              isScreen('つなぐ'),
              set('枠の色', 'green'),
              send('枠を光らせる'),
            ),
            either(
              x`読んだ枚数 = ${pairing('pairingRequiredParts')}`,
              [
                play('all read'),
                buzz('0.12, 0.06, 0.12, 0.06, 0.12, 0.06, 0.24'),
                set('次の合図', x`${timer} + 1`),
              ],
              [play('read'), buzz('0.06'), set('次の合図', x`${timer} + 0.5`)],
            ),
          ),
          wait(0.05),
        ),
      ],
    },
    {
      note: '台が出たら、2台で1つの和音を鳴らします。そのあとで、メッセージが届くまでの時間（遅れ）を測ります。',
      blocks: [
        // A script of its own, as the one that opens the table begins anew with it.
        when('台を出す'),
        // The two play one chord together. The one that read first says that it is ready, and the other one then gives the word.
        given(x`役 = 2`, say(`|${READY}|`)),
        set('期限', x`${timer} + ${CHORD_PATIENCE_MS / 1000}`),
        waitUntil(
          x`和音の合図 = 1 or ${timer} > 期限 or not (${isScreen('台')})`,
        ),
        given(
          isScreen('台'),
          given(x`役 = 1`, say(`|${CHIME}|`)),
          either(x`役 = 1`, [play('connected 1')], [play('connected 2')]),
          buzz('0.12, 0.06, 0.12, 0.06, 0.12, 0.06, 0.24'),
          // This takes about two seconds, in which the table is there already.
          rtc('syncClock', { PEER: x`相手` }),
          set('遅れ', x`${rtc('clockRoundTrip', { PEER: x`相手` })} / 2000000`),
        ),
      ],
    },
    {
      blocks: waitForOther.script,
      note: 'つながったら、カメラを止めて台を出します。',
    },
  ];
}

// ---------------------------------------------------------------- Sprites around the codes

const guideScripts: Script[] = [
  {
    note: '画面の名前と、だれが見せてだれが撮るかの絵です。',
    blocks: [
      when('画面が変わった'),
      go(0, 0),
      either(
        isScreen('台', '合わせる', 'つなぐ'),
        [hide],
        [costume(x`言語 & '-' & 画面`), show],
      ),
    ],
  },
];

/** The drawing of a code begins with `<svg xmlns="…" viewBox="0 0 77 77"`: its width comes after the fourth space. */
const measure = define(
  'QRコードの幅を調べる',
  [],
  [
    set('語', ''),
    set('番号', 1),
    set('空白の数', 0),
    until(
      x`空白の数 > 4 or 番号 > 200`,
      set(
        '文字',
        block('operator_letter_of', {
          LETTER: x`番号`,
          STRING: pairing('pairingQrPartSvg', {
            INDEX: pairing('pairingQrCurrentPart'),
            ...session,
          }),
        }),
      ),
      either(
        x`文字 = ' '`,
        [change('空白の数', 1)],
        [given(x`空白の数 = 4`, set('語', x`語 & 文字`))],
      ),
      change('番号', 1),
    ),
  ],
  true,
);
/** Keeps the code off the buttons and the texts. Both sprites that show one have it, so that they stay together. */
function placing(size: Input): {
  call: () => Block;
  scripts: readonly Script[];
} {
  const half = x`QRの最大 * QRの大きさ / 200`;
  const place = define(
    'QRコードを置く',
    [],
    [
      given(
        x`QRの大きさ < ${CODE_SIZE.least}`,
        set('QRの大きさ', CODE_SIZE.least),
      ),
      given(
        x`QRの大きさ > ${CODE_SIZE.most}`,
        set('QRの大きさ', CODE_SIZE.most),
      ),
      given(x`QRのX < QRの左 + ${half}`, set('QRのX', x`QRの左 + ${half}`)),
      given(x`QRのX > QRの右 - ${half}`, set('QRのX', x`QRの右 - ${half}`)),
      given(x`QRのY < QRの下 + ${half}`, set('QRのY', x`QRの下 + ${half}`)),
      given(x`QRのY > QRの上 - ${half}`, set('QRのY', x`QRの上 - ${half}`)),
      block('looks_setsizeto', { SIZE: size }),
      go(x`QRのX`, x`QRのY`),
    ],
    true,
  );
  return {
    call: place.call,
    scripts: [
      {
        note: 'QRコードは、ドラッグで動かせます。',
        blocks: [
          whenClicked,
          set('QRを動かした', 1),
          set('ずれX', x`QRのX - ${block('sensing_mousex')}`),
          set('ずれY', x`QRのY - ${block('sensing_mousey')}`),
          until(
            x`not ${condition('sensing_mousedown')}`,
            set('QRのX', x`${block('sensing_mousex')} + ずれX`),
            set('QRのY', x`${block('sensing_mousey')} + ずれY`),
            place.call(),
          ),
          send('並べる'),
        ],
      },
      { blocks: [when('並べる'), place.call()] },
      {
        blocks: place.script,
        note: 'ボタンや説明に重ならない範囲に収めます。',
      },
    ],
  };
}
const codePlace = placing(x`QRの最大 / QRの幅 * QRの大きさ`);
const statusPlace = placing(
  x`QRの最大 / ${block(`${DISPLAY}_qrCodeSize`)} * QRの大きさ`,
);

const sizeScripts = (side: number, y: number): Script[] => [
  alongTexts(x`文字のX + ${131 + side * 19}`, x`文字のY - 86`),
  {
    blocks: [
      when('画面が変わった'),
      go(162, y),
      either(isScreen('1', '2', 'B', '合わせる', 'つなぐ'), [show], [hide]),
    ],
  },
  {
    note: 'QRコードの大きさを変えます。',
    blocks: [
      whenClicked,
      set('QRの大きさを変えた', 1),
      change('QRの大きさ', side * CODE_SIZE.step),
      send('並べる'),
    ],
  },
];

const missing = x`',' & ${pairing('pairingMissingParts')} & ','`;
const isReadThere = (number: Input): Input =>
  x`${block('operator_length', { STRING: x`相手が読んだ番号` })} = floor((${pairing('pairingQrPartCount')} + ${MARKS_EACH - 1}) / ${MARKS_EACH}) * ${MARKS_EACH} and ${block('operator_letter_of', { LETTER: number, STRING: x`相手が読んだ番号` })} = 1`;
/** Leaves 0 if the other device needs no code of this one. */
const chooseCode = define(
  '次に見せる番号を決める',
  [],
  [
    set('見せる番号', 0),
    either(
      // While both show codes, neither can tell which it has read. Without news for long, every other turn does.
      x`見せ直す = 1 and 印の番 = 1 and ${pairing('pairingReceivedParts')} > 0`,
      [set('印の番', 0)],
      [
        set('見せ直す', 0),
        given(
          // An answer shows that the whole offer was read. Its first code tells that it is one.
          x`呼ぶ = 0 and not (役 = 1 and ${pairing('pairingReceivedParts')} > 0 and not ${contains(missing, ',1,')})`,
          given(
            x`${timer} - 印の時刻 > ${STALL_MS / 1000}`,
            set('見せ直す', 1),
          ),
          set('番号', x`見せた番号`),
          repeat(
            pairing('pairingQrPartCount'),
            given(
              x`見せる番号 = 0`,
              set('番号', x`番号 % ${pairing('pairingQrPartCount')} + 1`),
              given(
                x`見せ直す = 1 or not (${isReadThere(x`番号`)})`,
                set('見せる番号', x`番号`),
                set('見せた番号', x`番号`),
                set('印の番', 1),
              ),
            ),
          ),
        ),
      ],
    ),
  ],
  true,
);
const markRead = define(
  '読んだ番号を印にまとめる',
  [],
  [
    set('読んだ印', ''),
    given(
      x`${pairing('pairingReceivedParts')} > 0`,
      set('番号', 0),
      repeat(
        x`floor((${pairing('pairingRequiredParts')} + ${MARKS_EACH - 1}) / ${MARKS_EACH})`,
        set('語', 0),
        repeat(
          MARKS_EACH,
          change('番号', 1),
          set('語', x`語 * 2`),
          given(
            x`not (番号 > ${pairing('pairingRequiredParts')} or ${contains(missing, x`',' & 番号 & ','`)})`,
            change('語', 1),
          ),
        ),
        set(
          '読んだ印',
          x`読んだ印 & ${block(`${TEXT}_unicodefrom`, { NUM: x`語` })}`,
        ),
      ),
    ),
  ],
  true,
);

/** The entry of `FINENESS` that the other device can read, for the block of the extension. */
const ofFineness = (values: readonly (string | number)[]): Input =>
  block(`${TEXT}_split`, {
    ITEM: x`通じた細かさ + 1`,
    STRING: values.join(' '),
    SPLIT: ' ',
  });
/** `read` holds a 0 or 1 for each code. Only what was not read is split again; everything if it is empty. */
const useFineness = (read: Input): Block =>
  pairing('setPairingQrFineness', {
    ...session,
    VERSION: ofFineness(FINENESS.map(({ version }) => version)),
    LEVEL: ofFineness(FINENESS.map(({ level }) => level)),
    READ: read,
  });

const showCode: Block[] = [
  measure.call(),
  set('QRの幅', x`語`),
  codePlace.call(),
  show,
];

const codeScripts: Script[] = [
  {
    note: '画面①では、相手がこの作品を開くためのQRコードを見せます。',
    blocks: [
      when('画面が変わった'),
      hide,
      given(
        isScreen('1'),
        costume('address'),
        set('QRの幅', art.CODE),
        codePlace.call(),
        show,
      ),
    ],
  },
  {
    note: '接続に使うQRコードは何枚かに分かれています。0.35秒ごとに次の1枚に替えます。向かい合わせでは、相手がまだ読んでいないものだけを見せ、読んだと伝わったらすぐ次に替えます。',
    blocks: [
      when('QRを見せる'),
      // The extension puts the costume back as soon as the exchange is over, in the size of the code.
      costume('empty'),
      set('見せた番号', 0),
      set('印の時刻', timer),
      set('見せる番号', 0),
      set('見せ直す', 0),
      set('分け直す', 0),
      given(isScreen('つなぐ'), useFineness('')),
      until(
        // Once connected, there is nothing left to show.
        x`not (${isScreen('2', 'B', 'つなぐ')}) or ${pairing('pairingQrPartCount')} = 0`,
        either(
          isScreen('つなぐ'),
          [
            given(
              x`分け直す = 1`,
              set('分け直す', 0),
              useFineness(''),
              set('見せた番号', 0),
            ),
            given(
              // This fineness is not read well enough. What was not read goes on in codes one step coarser.
              x`見せる番号 > 0 and 通じた細かさ > 0 and ${timer} - 印の時刻 > ${FINE_STALL_MS / 1000}`,
              change('通じた細かさ', -1),
              // The 0 at the end says that nothing was read, if nothing was told.
              useFineness(x`相手が読んだ番号 & 0`),
              set('相手が読んだ番号', ''),
              set('印の時刻', timer),
              set('見せた番号', 0),
            ),
            chooseCode.call(),
            either(
              x`見せる番号 = 0`,
              [hide, wait(x`0.05 + 見せ直す * ${TURN_MS / 1000 - 0.05}`)],
              [
                pairing('showPairingQrPart', {
                  ...session,
                  INDEX: x`見せる番号`,
                }),
                ...showCode,
                set('替える時刻', x`${timer} + ${TURN_MS / 1000}`),
                waitUntil(
                  x`${timer} > 替える時刻 or 呼ぶ = 1 or 見せ直す = 0 and ${isReadThere(x`見せる番号`)}`,
                ),
              ],
            ),
          ],
          [pairing('showNextPairingQrPart'), ...showCode, wait(TURN_MS / 1000)],
        ),
      ),
      set('見せる番号', 0),
      hide,
      pairing('endPairingQrDisplay'),
    ],
  },
  {
    blocks: measure.script,
    note: 'QRコードの絵（SVG）の始めにある幅を読み、いつも同じ大きさで見せます。',
  },
  {
    blocks: chooseCode.script,
    note: '相手がまだ読んでいない番号を、順に選びます。3秒たっても新しく読んだと伝わらなければ、すべて見せ直します。その間は、どれを読んだかも1つおきに見せます。',
  },
  ...codePlace.scripts,
];

/** What stays in its place on the table while the table is turned. */
const whenTurned = (toX: number, toY: number): Script => ({
  blocks: [when('台を回す'), given(isScreen('台'), ...onTable(toX, toY))],
});

const buttonScripts: Script[] = [
  whenTurned(0, -58),
  alongTexts(x`文字のX`, x`文字のY - 242`),
  {
    note: '画面①②、向かい合わせの始め、失敗のあとでは、次に進むボタンです。',
    blocks: [
      when('画面が変わった'),
      hide,
      go(0, -242),
      pointing(90),
      block('looks_setsizeto', { SIZE: 100 }),
      given(
        isScreen('1', '2', '向かい合わせ', '失敗'),
        costume(x`言語 & '-' & 画面`),
        show,
      ),
    ],
  },
  {
    note: '向かい合わせでは、互いに読めている間だけ押せます。',
    blocks: [
      when('見張る'),
      costume(x`言語 & '-合わせる'`),
      until(
        x`not (${isScreen('合わせる')})`,
        either(x`見られている = 1 and 用意 = 0`, [show], [hide]),
      ),
      given(isScreen('つなぐ'), hide),
    ],
  },
  {
    note: '台の上では、カードのボタンです。',
    blocks: [
      when('カードが変わった'),
      ...onTable(0, -58),
      block('looks_setsizeto', { SIZE: 88 }),
      either(x`カード = ''`, [hide], [costume(x`言語 & '-' & カード`), show]),
    ],
  },
  {
    blocks: [
      whenClicked,
      either(
        isScreen('台'),
        [
          either(x`カード = '終わり'`, openScreen(x`最初の画面`), [
            send('はじめる'),
          ]),
        ],
        [
          either(isScreen('1'), openScreen('2'), [
            either(isScreen('2'), openScreen('3'), [
              either(isScreen('向かい合わせ'), openScreen('合わせる'), [
                either(
                  isScreen('合わせる'),
                  [set('用意', 1)],
                  openScreen(x`最初の画面`),
                ),
              ]),
            ]),
          ]),
        ],
      ),
    ],
  },
];

const backScripts: Script[] = [
  {
    blocks: [
      when('画面が変わった'),
      either(isScreen('台'), onTable(-150, -250), [
        go(-150, 249),
        pointing(90),
      ]),
      either(isScreen('1', '向かい合わせ'), [hide], [show]),
    ],
  },
  whenTurned(-150, -250),
  alongTexts(x`文字のX - 150`, x`上のボタンのY`),
  {
    note: '1つ前の画面に戻ります。台では、相手にやめることを伝えてから戻ります。',
    blocks: [
      whenClicked,
      given(isScreen('台'), say('|bye|'), wait(0.2)),
      either(isScreen('3'), openScreen('2'), [
        either(isScreen('B'), openScreen('A'), [
          either(
            x`最初の画面 = '向かい合わせ'`,
            openScreen('向かい合わせ'),
            openScreen('1'),
          ),
        ]),
      ]),
    ],
  },
];

const turnScripts: Script[] = [
  {
    note: '台の上下を逆にします。置く向きは端末ごとに選べ、相手の画面は変わりません。',
    blocks: [whenClicked, set('上下', x`0 - 上下`), send('台を回す')],
  },
  whenTurned(150, -250),
  { blocks: [when('台を出す'), show] },
  {
    blocks: [when('画面が変わった'), given(x`not (${isScreen('台')})`, hide)],
  },
];

const swapScripts: Script[] = [
  {
    note: '先に見せる側と、先に読む側を入れ替えます。',
    blocks: [
      when('画面が変わった'),
      hide,
      go(56, 249),
      given(isScreen('1', '2', 'A'), costume(x`言語 & '-' & 画面`), show),
    ],
  },
  {
    blocks: [
      whenClicked,
      either(isScreen('A'), openScreen('2'), openScreen('A')),
    ],
  },
];

const cameraScripts: Script[] = [
  {
    note: 'カメラが2台以上あるときは、順に切り替えられます。',
    blocks: [
      when('読み取りを見守る'),
      go(100, -46),
      given(
        x`${isScreen('3', 'A')} and ${anyCamera('cameraDeviceCount')} > 1`,
        costume(x`言語`),
        show,
      ),
    ],
  },
  {
    blocks: [
      when('見張る'),
      go(x`文字のX + 100`, x`上のボタンのY`),
      given(x`${anyCamera('cameraDeviceCount')} > 1`, costume(x`言語`), show),
    ],
  },
  { blocks: [when('画面が変わった'), hide] },
  {
    blocks: [
      whenClicked,
      set('カメラ番号', x`カメラ番号 % ${anyCamera('cameraDeviceCount')} + 1`),
      set('カメラを替えた', 1),
      ...turnCamera,
      given(isScreen('3', 'A'), showPreview),
    ],
  },
];

// ---------------------------------------------------------------- Two devices face to face

/**
 * Both devices show a code and read at the same time. Until they start, the code says
 * `TWAH`, the own number, the number of the device in sight, and how far this one is:
 * 1 sees the other, 2 wants to start, 3 has started. Without anyone in sight it is the address.
 */
const isPaired = condition(`${PAIRING}_isPairingConnected`, session);
/** Everything was read. The connection needs no more codes, so losing sight of the other device does not matter. */
const isWhole = x`${isPaired} or ${pairing('pairingPhase')} = 'answer-received' or ${pairing('pairingPhase')} = 'connecting'`;

const filledUp = (index: 1 | 2): Input =>
  x`語 & ${block(`${TEXT}_letters_of`, { LETTER1: 1, LETTER2: FINENESS[index].length - FACING.length - 14, STRING: FILLING.repeat(FINENESS[index].length) })}`;

const statusScripts: Script[] = [
  {
    note: '相手を探す間は、この作品のアドレスと自分の番号をQRコードにして見せます。相手が見えたら、相手の番号と、どこまで進んだか（1:見えた 2:始めたい 3:始めた）を見せます。始めるまでは、1つおきに細かいQRコードにして、相手のカメラがどこまで読めるかを確かめます。',
    blocks: [
      when('画面が変わった'),
      block(`${DISPLAY}_hideQrCode`),
      hide,
      set('見せている', ''),
      until(
        x`not (${facingScreens})`,
        either(
          x`${isScreen('つなぐ')} and 見せる番号 > 0`,
          [hide],
          [
            either(
              isScreen('つなぐ'),
              [
                markRead.call(),
                set(
                  '語',
                  x`${FACING} & 自分の番号 & 相手の番号 & 3 & 読んだ印`,
                ),
              ],
              [
                either(
                  x`見える = 1`,
                  [
                    set(
                      '語',
                      x`${FACING} & 自分の番号 & 相手の番号 & (用意 + 1) & 相手の細かさ`,
                    ),
                    // Every other code is a finer one, to find out what the other device can read.
                    set('拍', x`floor(${timer} * ${1000 / PROBE_MS}) % 4`),
                    given(
                      x`拍 % 2 = 1 and 通じた細かさ < ${FINENESS.length - 1}`,
                      either(
                        x`拍 = 1 or 通じた細かさ = 1`,
                        [set('語', filledUp(2))],
                        [set('語', filledUp(1))],
                      ),
                    ),
                  ],
                  [set('語', x`${FACE_ADDRESS + '#'} & 自分の番号`)],
                ),
              ],
            ),
            given(
              x`not ${identical(x`語`, x`見せている`)}`,
              set('見せている', x`語`),
              block(`${DISPLAY}_showQrCodeWithin`, {
                TEXT: x`見せている`,
                LEVEL: menu(
                  `${DISPLAY}_menu_errorCorrectionLevels`,
                  'errorCorrectionLevels',
                  'M',
                ),
                SIZE: art.CODE,
              }),
            ),
            statusPlace.call(),
            show,
          ],
        ),
      ),
      block(`${DISPLAY}_hideQrCode`),
      hide,
    ],
  },
  ...statusPlace.scripts,
  {
    blocks: markRead.script,
    note: '受け取った番号を1、まだの番号を0として、7つずつASCIIの1文字にまとめます。相手は、0の番号だけを見せます。',
  },
];

function watchScripts(): Script[] {
  const six = define(
    '番号を読む %s 文字目から6文字 文 %s',
    ['始め', '文'],
    [
      set('語', ''),
      set('番号', x`#始め`),
      repeat(
        6,
        set(
          '語',
          x`語 & ${block('operator_letter_of', { LETTER: x`番号`, STRING: x`#文` })}`,
        ),
        change('番号', 1),
      ),
    ],
    true,
  );
  const seen = define(
    '相手が見えた',
    [],
    [
      set('見える', 1),
      set('見えた時刻', timer),
      given(
        x`not (${timer} < 次の合図)`,
        either(
          x`${timer} - 次の合図 < 0.25`,
          [change('次の合図', 0.5)],
          [set('次の合図', x`${timer} + 0.5`)],
        ),
        block(`${VIBRATION}_start`, { SECONDS: 0.035 }),
        set('枠の色', 'gray'),
        send('枠を光らせる'),
      ),
    ],
    true,
  );
  const understand = define(
    '読めた文を調べる %s',
    ['文'],
    [
      // 4 is one of the codes that carry the connection.
      set('読めた番号', 0),
      set('読めた宛先', 0),
      set('読めた状態', 4),
      set('読めた印', ''),
      set('読めた段階', 0),
      set('返された細かさ', 0),
      either(
        x`${contains(x`#文`, FACE_ADDRESS + '#')} or ${contains(x`#文`, PAGE_FACE_ADDRESS + '#')}`,
        [
          // The page shows its own address, which is shorter.
          either(
            contains(x`#文`, FACE_ADDRESS + '#'),
            [six.call(FACE_ADDRESS.length + 2, x`#文`)],
            [six.call(PAGE_FACE_ADDRESS.length + 2, x`#文`)],
          ),
          set('読めた番号', x`語`),
          set('読めた状態', 0),
        ],
        [
          given(
            contains(x`#文`, FACING),
            six.call(FACING.length + 1, x`#文`),
            set('読めた番号', x`語`),
            six.call(FACING.length + 7, x`#文`),
            set('読めた宛先', x`語`),
            set(
              '読めた状態',
              block('operator_letter_of', {
                LETTER: FACING.length + 13,
                STRING: x`#文`,
              }),
            ),
            either(
              x`読めた状態 = 3`,
              [
                set(
                  '読めた印',
                  block(`${TEXT}_letters_of`, {
                    LETTER1: FACING.length + 14,
                    LETTER2: block('operator_length', { STRING: x`#文` }),
                    STRING: x`#文`,
                  }),
                ),
              ],
              [
                set(
                  '返された細かさ',
                  block('operator_letter_of', {
                    LETTER: FACING.length + 14,
                    STRING: x`#文`,
                  }),
                ),
                ...FINENESS.map(({ length }, index) =>
                  given(
                    x`not (${block('operator_length', { STRING: x`#文` })} < ${length})`,
                    set('読めた段階', index),
                  ),
                ).slice(1),
              ],
            ),
          ),
        ],
      ),
    ],
    true,
  );
  const lengthOf = (text: Input): Input =>
    block('operator_length', { STRING: text });
  const spread = define(
    '相手の印を番号ごとに分ける',
    [],
    [
      set('相手が読んだ番号', ''),
      set('番号', 1),
      until(
        x`番号 > ${lengthOf(x`相手が読んだ印`)}`,
        set(
          '語',
          block('operator_letter_of', {
            LETTER: x`番号`,
            STRING: x`相手が読んだ印`,
          }),
        ),
        set('値', block(`${TEXT}_unicodeof`, { STRING: x`語` })),
        set('長さ', 1),
        given(
          x`語 = '<'`,
          set('名前の番号', 1),
          repeat(
            CONTROLS.split(' ').length,
            set(
              '名前',
              x`'<' & ${block(`${TEXT}_split`, { ITEM: x`名前の番号`, STRING: CONTROLS, SPLIT: ' ' })} & '>'`,
            ),
            given(
              x`${block(`${TEXT}_letters_of`, { LETTER1: x`番号`, LETTER2: x`番号 + ${lengthOf(x`名前`)} - 1`, STRING: x`相手が読んだ印` })} = 名前`,
              set('値', x`名前の番号 - 1`),
              set('長さ', lengthOf(x`名前`)),
            ),
            change('名前の番号', 1),
          ),
          given(x`値 = 32`, set('値', 127)),
        ),
        set('名前の番号', 64),
        repeat(
          MARKS_EACH,
          set(
            '相手が読んだ番号',
            x`相手が読んだ番号 & (floor(値 / 名前の番号) % 2)`,
          ),
          set('名前の番号', x`名前の番号 / 2`),
        ),
        change('番号', x`長さ`),
      ),
    ],
    true,
  );
  const begin = [
    set('始めた時刻', timer),
    set('呼ぶ', 0),
    ...openScreen('つなぐ'),
  ];
  const answerTo = define(
    '相手のようすに合わせる',
    [],
    [
      either(
        isScreen('合わせる'),
        [
          either(
            x`読めた状態 = 4`,
            [given(x`用意 = 1`, ...begin)],
            [
              given(
                // A short blur changes nothing about how fine the codes of the same device may be.
                x`not (読めた番号 = 相手の番号) or ${timer} - 見えた時刻 > ${KEEP_MS / 1000}`,
                set('相手の細かさ', 0),
                set('通じた細かさ', 0),
              ),
              seen.call(),
              set('相手の番号', x`読めた番号`),
              either(
                x`読めた宛先 = 自分の番号`,
                [
                  given(
                    x`読めた段階 > 相手の細かさ`,
                    set('相手の細かさ', x`読めた段階`),
                  ),
                  given(
                    x`返された細かさ > 通じた細かさ`,
                    set('通じた細かさ', x`返された細かさ`),
                  ),
                  given(
                    x`見られている = 0`,
                    set('見られている', 1),
                    set('両方の時刻', timer),
                  ),
                  given(
                    x`${timer} - 両方の時刻 > ${START_MS / 1000}`,
                    set('用意', 1),
                  ),
                  given(
                    // Without anything read yet, the other device has only just started, because this one wanted to.
                    x`読めた状態 = 2 or 読めた状態 = 3 and (用意 = 1 or 読めた印 = '')`,
                    ...begin,
                  ),
                ],
                [set('見られている', 0), set('用意', 0)],
              ),
            ],
          ),
        ],
        [
          either(
            x`読めた状態 = 4 or 読めた番号 = 相手の番号`,
            [
              seen.call(),
              either(
                x`読めた状態 < 2`,
                [
                  either(
                    x`${timer} - 始めた時刻 < ${CALL_MS / 1000} and ${pairing('pairingReceivedParts')} = 0 and 相手が読んだ印 = ''`,
                    // It wanted to start as well, but has not yet.
                    [set('呼ぶ', 1), set('印の時刻', timer)],
                    // It has gone back to looking for this one.
                    openScreen('合わせる'),
                  ),
                ],
                [
                  given(
                    x`呼ぶ = 1 and 読めた状態 > 2`,
                    set('呼ぶ', 0),
                    set('印の時刻', timer),
                  ),
                ],
              ),
              given(
                x`読めた状態 = 3 and 読めた宛先 = 自分の番号 and not ${identical(x`読めた印`, x`相手が読んだ印`)}`,
                set('相手が読んだ印', x`読めた印`),
                spread.call(),
                set('印の時刻', timer),
                // It has dropped what it had read, so the rest of the message alone is no use to it.
                given(x`読めた印 = ''`, set('分け直す', 1)),
              ),
            ],
            [
              given(
                // It may have begun anew, under another number.
                x`読めた状態 = 0 and ${timer} - 見えた時刻 > ${LOST} and not ${isWhole}`,
                ...openScreen('合わせる'),
              ),
            ],
          ),
        ],
      ),
    ],
    true,
  );
  return [
    {
      note: '相手のQRコードを読み続けます。読めている間は、0.5秒ごとに短く1回振動し、画面の枠が灰色に光ります。接続に必要なQRコードを新しく受け取ったときは、緑に光ります。',
      blocks: [
        when('見張る'),
        until(
          x`not (${facingScreens})`,
          either(
            cameraRuns,
            [
              block(`${ZXING}_waitForQrTextSetRuntimeVar`, {
                ...theCamera,
                RUNTIME_VAR: '読めたQRコード',
              }),
              understand.call(
                block(`${TEMPORARY}_getRuntimeVariable`, {
                  VAR: '読めたQRコード',
                }),
              ),
              // In a mirror, this device sees itself.
              given(
                x`${facingScreens} and not (読めた番号 = 自分の番号)`,
                answerTo.call(),
              ),
            ],
            [wait(0.1)],
          ),
        ),
      ],
    },
    {
      note: '相手のQRコードが見えなくなったら、2回続けて振動して、あとは黙ります。',
      blocks: [
        when('見張る'),
        go(x`文字のX`, x`文字のY`),
        until(
          x`not (${facingScreens})`,
          given(
            x`見える = 1 and ${timer} - 見えた時刻 > ${GONE} and not ${isPaired}`,
            set('見える', 0),
            set('見られている', 0),
            set('用意', 0),
            set('次の合図', 0),
            buzz('0.07, 0.11, 0.07'),
          ),
          given(
            x`${isScreen('つなぐ')} and 見える = 0 and ${timer} - 見えた時刻 > ${GIVE_UP} and not ${isWhole}`,
            ...openScreen('合わせる'),
          ),
          either(
            isScreen('つなぐ'),
            [
              either(
                x`見える = 1 or ${isWhole}`,
                [costume(x`言語 & '-つなぐ'`)],
                [costume(x`言語 & '-見える0'`)],
              ),
            ],
            [
              either(
                x`見られている = 0`,
                [costume(x`言語 & '-見える' & 見える`)],
                [
                  either(
                    x`用意 = 1`,
                    [costume(x`言語 & '-用意'`)],
                    [costume(x`言語 & '-互い'`)],
                  ),
                ],
              ),
            ],
          ),
          show,
        ),
        hide,
      ],
    },
    {
      blocks: [when('画面が変わった'), given(x`not (${facingScreens})`, hide)],
    },
    {
      blocks: answerTo.script,
      note: '互いに1秒読めていたら、つなぎ始めます。読めた瞬間にだけ調べるので、ちらっと見えただけでは始まりません。始めた直後に相手がまだ始めていなければ、6秒までは「3:始めた」を見せて呼びます。',
    },
    {
      blocks: spread.script,
      note: 'ASCIIの1文字を、7つの番号の1（読んだ）と0（まだ）に戻します。制御文字は、読み取りのブロックが <NUL> のような名前に替えているので、名前から元の値を調べます。',
    },
    { blocks: seen.script },
    { blocks: understand.script },
    { blocks: six.script },
  ];
}

const toneScripts: Script[] = [
  {
    note: 'どこまでも上がり続けるように聞こえる音（シェパード・トーン、無限音階）です。同じ音を2つの名前で持ち、終わりと始めを重ねて、切れ目なく続けます。',
    blocks: [
      when('見張る'),
      block('sound_stopallsounds'),
      block('sound_setvolumeto', { VOLUME: 0 }),
      until(
        x`not (${facingScreens})`,
        play('無限音階1'),
        wait(ROUND_SECONDS),
        given(facingScreens, play('無限音階2'), wait(ROUND_SECONDS)),
      ),
    ],
  },
  {
    note: '相手のQRコードが見えている間だけ、聞こえる大きさにします。',
    blocks: [
      when('見張る'),
      until(
        x`not (${facingScreens})`,
        block('sound_changevolumeby', {
          VOLUME: x`20 * 見える - 10`,
        }),
      ),
      repeat(10, block('sound_changevolumeby', { VOLUME: -10 })),
    ],
  },
];

/** One side of the frame around the whole stage, whatever its shape. */
const edgeScripts = (toX: Input, toY: Input): Script[] => [
  {
    blocks: [
      when('枠を光らせる'),
      go(toX, toY),
      costume(x`枠の色`),
      // In front of the texts, whose white ground would hide parts of it. The code keeps clear of it.
      block('looks_gotofrontback', {}, { FRONT_BACK: 'front' }),
      block('looks_cleargraphiceffects'),
      show,
      wait(0.07),
      repeat(
        4,
        block('looks_changeeffectby', { CHANGE: 25 }, { EFFECT: 'GHOST' }),
      ),
      hide,
    ],
  },
];

// ---------------------------------------------------------------- The game

const number = (value: number): Input => value;
const least = PUCK;
const most = WIDTH - PUCK;

function puckScripts(): Script[] {
  const tell = define(
    '相手に伝える %s %s %s %s %s',
    ['種類', 'a', 'b', 'c', 'd'],
    [say(x`'|' & #種類 & '|' & #a & '|' & #b & '|' & #c & '|' & #d & '|'`)],
    true,
  );
  const tellPuck = (kind: string): Block =>
    tell.call(kind, x`パックX`, x`パックY`, x`パックvx`, x`パックvy`);
  const split = define(
    '｜で区切って読む %s',
    ['文'],
    [
      clear('受信'),
      set('語', ''),
      set('番号', 1),
      repeat(
        block('operator_length', { STRING: x`#文` }),
        either(
          x`${block('operator_letter_of', { LETTER: x`番号`, STRING: x`#文` })} = '|'`,
          [add('受信', x`語`), set('語', '')],
          [
            set(
              '語',
              x`語 & ${block('operator_letter_of', { LETTER: x`番号`, STRING: x`#文` })}`,
            ),
          ],
        ),
        change('番号', 1),
      ),
    ],
    true,
  );
  const serve = define(
    'パックを置く 自分の側か %s',
    ['自分'],
    [
      set('持っている', x`#自分`),
      set('止まりかけ', 0),
      set('パックX', WIDTH / 2),
      either(
        x`#自分 = 1`,
        [set('パックY', LENGTH * 0.45)],
        [set('パックY', -LENGTH * 0.45)],
      ),
      set('パックvx', 0),
      set('パックvy', 0),
    ],
    true,
  );
  const begin = define(
    '第 %s 回を始める',
    ['回'],
    [
      set('回', x`#回`),
      set('自分の点', 0),
      set('相手の点', 0),
      set('動いている', 0),
      either(x`(#回 + 役) % 2 = 0`, [serve.call(1)], [serve.call(0)]),
      ...showCard(''),
      send('数える'),
    ],
    true,
  );
  const limitX: Block[] = [
    given(x`パックX < ${least}`, set('パックX', least)),
    given(x`パックX > ${most}`, set('パックX', most)),
  ];
  // The other half is seen from the other end: every value is turned over.
  const takeOver = define(
    '相手から聞いた位置に置く',
    [],
    [
      set('パックvx', x`0 - ${item('受信', 5)}`),
      set('パックvy', x`0 - ${item('受信', 6)}`),
      set('パックX', x`${WIDTH} - ${item('受信', 3)} + パックvx * 遅れ`),
      set('パックY', x`0 - ${item('受信', 4)} + パックvy * 遅れ`),
      ...limitX,
    ],
    true,
  );
  const whenOver = given(
    x`自分の点 = ${TO_WIN} or 相手の点 = ${TO_WIN}`,
    set('動いている', 0),
    either(x`自分の点 = ${TO_WIN}`, showCard('勝ち'), showCard('負け')),
  );
  const receive = define(
    '届いたメッセージを読む',
    [],
    [
      until(
        x`not ${condition(`${WEBRTC}_hasMessages`)}`,
        split.call(rtc('nextMessage')),
        given(
          x`${item('受信', 2)} = 'start' and ${item('受信', 3)} > 回`,
          begin.call(item('受信', 3)),
        ),
        given(x`${item('受信', 2)} = 'at' and 持っている = 0`, takeOver.call()),
        given(
          x`${item('受信', 2)} = 'pass'`,
          set('持っている', 1),
          set('止まりかけ', 0),
          takeOver.call(),
        ),
        given(
          x`${item('受信', 2)} = 'goal'`,
          set('自分の点', item('受信', 3)),
          serve.call(0),
          play('won'),
          whenOver,
        ),
        given(
          x`${item('受信', 2)} = ${READY} or ${item('受信', 2)} = ${CHIME}`,
          set('和音の合図', 1),
        ),
        given(
          x`${item('受信', 2)} = 'bye'`,
          set('動いている', 0),
          ...showCard('終わり'),
        ),
      ),
    ],
    true,
  );
  const farthest = MALLET_SPEED * STEP;
  const moveMallet = define(
    'マレットを進める',
    [],
    [
      set('dx', x`狙いX - マレットX`),
      set('dy', x`狙いY - マレットY`),
      set('距離', x`sqrt(dx * dx + dy * dy)`),
      set('割合', 0.35),
      given(
        x`距離 > ${number(farthest)}`,
        set('割合', x`0.35 * ${number(farthest)} / 距離`),
      ),
      set('マレットvx', x`dx * 割合 / ${STEP}`),
      set('マレットvy', x`dy * 割合 / ${STEP}`),
      change('マレットX', x`dx * 割合`),
      change('マレットY', x`dy * 割合`),
    ],
    true,
  );
  const meetMallet = define(
    'マレットに当たったら跳ね返る',
    [],
    [
      set('dx', x`パックX - マレットX`),
      set('dy', x`パックY - マレットY`),
      set('距離', x`sqrt(dx * dx + dy * dy)`),
      given(
        x`距離 < ${PUCK + MALLET}`,
        either(
          x`距離 = 0`,
          [set('dx', 0), set('dy', -1)],
          [set('dx', x`dx / 距離`), set('dy', x`dy / 距離`)],
        ),
        set('パックX', x`マレットX + dx * ${PUCK + MALLET}`),
        set('パックY', x`マレットY + dy * ${PUCK + MALLET}`),
        set(
          '近づく速さ',
          x`(マレットvx - パックvx) * dx + (マレットvy - パックvy) * dy`,
        ),
        given(
          x`近づく速さ > 0`,
          change('パックvx', x`${1 + BOUNCE} * 近づく速さ * dx`),
          change('パックvy', x`${1 + BOUNCE} * 近づく速さ * dy`),
          set('速さ', x`sqrt(パックvx * パックvx + パックvy * パックvy)`),
          given(
            x`速さ > ${MAX_SPEED}`,
            set('パックvx', x`パックvx * ${MAX_SPEED} / 速さ`),
            set('パックvy', x`パックvy * ${MAX_SPEED} / 速さ`),
          ),
          given(x`近づく速さ > 5`, play('hit')),
        ),
      ),
    ],
    true,
  );
  const bounce = (name: string): Block =>
    set(name, x`0 - ${{ variable: name }} * ${BOUNCE}`);
  const meetWalls = define(
    '壁に当たったら跳ね返る',
    [],
    [
      given(
        x`パックX < ${least} and パックvx < 0 or パックX > ${most} and パックvx > 0`,
        given(x`abs(パックvx) > ${SLOW}`, play('wall')),
        bounce('パックvx'),
      ),
      ...limitX,
      given(
        x`パックY > ${LENGTH - PUCK} and abs(パックX - ${WIDTH / 2}) > ${(GOAL - PUCK) / 2}`,
        either(
          x`パックY > ${LENGTH}`,
          [
            // Already between the posts.
            either(
              x`パックX < ${WIDTH / 2}`,
              [set('パックX', (WIDTH - GOAL + PUCK) / 2)],
              [set('パックX', (WIDTH + GOAL - PUCK) / 2)],
            ),
          ],
          [
            set('パックY', LENGTH - PUCK),
            given(
              x`パックvy > 0`,
              given(x`パックvy > ${SLOW}`, play('wall')),
              bounce('パックvy'),
            ),
          ],
        ),
      ),
    ],
    true,
  );
  const freeStuck = define(
    '隅で止まったら真ん中へ戻す',
    [],
    [
      either(
        x`sqrt(パックvx * パックvx + パックvy * パックvy) < ${SLOW} and (abs(パックX - ${WIDTH / 2}) > ${WIDTH / 4} or abs(パックY - ${LENGTH / 2}) > ${LENGTH / 4})`,
        [change('止まりかけ', STEP)],
        [set('止まりかけ', 0)],
      ),
      given(
        x`止まりかけ > ${STUCK_SECONDS}`,
        set('止まりかけ', 0),
        set('パックvx', x`(${WIDTH / 2} - パックX) * 0.8`),
        set('パックvy', x`(${LENGTH / 2} - パックY) * 0.8`),
      ),
    ],
    true,
  );
  const glide = Number((GLIDE ** STEP).toFixed(6));
  const movePuck = define(
    '自分の側のパックを進める',
    [],
    [
      change('パックX', x`パックvx * ${STEP}`),
      change('パックY', x`パックvy * ${STEP}`),
      set('パックvx', x`パックvx * ${glide}`),
      set('パックvy', x`パックvy * ${glide}`),
      meetMallet.call(),
      meetWalls.call(),
      freeStuck.call(),
      given(x`パックY < 0`, set('持っている', 0), tellPuck('pass')),
      given(
        x`パックY > ${LENGTH + PUCK}`,
        change('相手の点', 1),
        serve.call(1),
        tell.call('goal', x`相手の点`, '', '', ''),
        play('lost'),
        whenOver,
      ),
    ],
    true,
  );
  const step = define(
    '240分の1秒進める',
    [],
    [
      moveMallet.call(),
      given(
        x`動いている = 1`,
        either(
          x`持っている = 1`,
          [movePuck.call()],
          [
            // On the other half it only goes on as last heard of.
            change('パックX', x`パックvx * ${STEP}`),
            change('パックY', x`パックvy * ${STEP}`),
            ...limitX,
            given(x`パックY > 0`, set('パックY', 0)),
          ],
        ),
      ),
    ],
    true,
  );
  // A loop outside of a custom block waits for the next picture after every turn, which would slow the game down.
  const catchUp = define(
    'たまった時間の分だけ進める',
    [],
    [until(x`余り < ${STEP}`, step.call(), change('余り', -STEP))],
    true,
  );
  const aim = define(
    'マウスか指の位置をねらう',
    [],
    [
      set(
        '狙いX',
        x`${WIDTH / 2} + ${block('sensing_mousex')} * 上下 / ${art.SCALE}`,
      ),
      set(
        '狙いY',
        x`${LENGTH / 2} - ${block('sensing_mousey')} * 上下 / ${art.SCALE}`,
      ),
      ...(
        [
          ['狙いX', WIDTH],
          ['狙いY', LENGTH],
        ] as const
      ).flatMap(([name, size]) => [
        given(x`${{ variable: name }} < ${MALLET}`, set(name, MALLET)),
        given(
          x`${{ variable: name }} > ${size - MALLET}`,
          set(name, size - MALLET),
        ),
      ]),
    ],
    true,
  );
  return [
    {
      note: 'ゲームの本体です。パックが自分の側にある間は、この端末が動きを計算します。真ん中の線を越えたら「pass」を送り、続きは相手の端末が計算します。',
      blocks: [
        when('台を出す'),
        hide,
        set('前の時刻', timer),
        set('余り', 0),
        until(
          x`not (${isScreen('台')})`,
          receive.call(),
          change('余り', x`${timer} - 前の時刻`),
          change('送ってから', x`${timer} - 前の時刻`),
          set('前の時刻', timer),
          // After a pause of the page, the game goes on from where it was.
          given(x`余り > 0.05`, set('余り', 0.05)),
          aim.call(),
          catchUp.call(),
          given(
            x`送ってから > 0.04 and 動いている = 1 and 持っている = 1`,
            set('送ってから', 0),
            tellPuck('at'),
          ),
          ...onTable(
            x`(パックX - ${WIDTH / 2}) * ${art.SCALE}`,
            x`(${LENGTH / 2} - パックY) * ${art.SCALE}`,
          ),
          either(x`回 > 0 and パックY > ${-PUCK}`, [show], [hide]),
          given(
            x`${rtc('connectionState', { PEER: x`相手` })} = 'failed' and not (カード = '終わり')`,
            set('動いている', 0),
            ...showCard('終わり'),
          ),
        ),
        hide,
      ],
    },
    {
      note: 'どちらかがボタンを押すと、2台とも始まります。',
      blocks: [
        when('はじめる'),
        tell.call('start', x`回 + 1`, '', '', ''),
        begin.call(x`回 + 1`),
      ],
    },
    {
      blocks: catchUp.script,
      note: '「画面を再描画せずに実行する」にしてあります。そうしないと、1コマに1回しか進まず、試合がゆっくりになります。',
    },
    { blocks: step.script },
    { blocks: movePuck.script },
    {
      blocks: meetMallet.script,
      note: 'マレットからパックへの向き（dx, dy）に、近づく速さの分だけ跳ね返します。',
    },
    {
      blocks: meetWalls.script,
      note: '手前の壁には、ゴールの分だけ穴があいています。',
    },
    { blocks: freeStuck.script },
    {
      blocks: moveMallet.script,
      note: '指の位置に少しずつ近づけて、速さがなめらかに出るようにします。',
    },
    { blocks: aim.script },
    { blocks: receive.script },
    {
      blocks: takeOver.script,
      note: '相手とは向きが逆なので、位置も速さも裏返します。届くまでの遅れの分だけ先へ進めます。',
    },
    { blocks: split.script },
    { blocks: tell.script },
    { blocks: begin.script },
    { blocks: serve.script },
  ];
}

const follow = (...body: Block[]): Block =>
  until(x`not (${isScreen('台')})`, ...body);
const malletScripts: Script[] = [
  {
    blocks: [
      when('台を出す'),
      costume(x`役`),
      show,
      follow(
        ...onTable(
          x`(マレットX - ${WIDTH / 2}) * ${art.SCALE}`,
          x`(${LENGTH / 2} - マレットY) * ${art.SCALE}`,
        ),
      ),
      hide,
    ],
  },
];
const arrowScripts: Script[] = [
  {
    note: 'パックが相手の側にある間、どこから来そうかを示します。',
    blocks: [
      when('台を出す'),
      follow(
        ...onTable(x`(パックX - ${WIDTH / 2}) * ${art.SCALE}`, 250),
        block('looks_setsizeto', { SIZE: x`100 + パックY / 2` }),
        either(
          x`回 > 0 and パックY < ${-PUCK} and カード = ''`,
          [show],
          [hide],
        ),
      ),
      hide,
    ],
  },
];
const scoreScripts = (name: string, place: number, mine: boolean): Script[] => [
  {
    blocks: [
      when('台を出す'),
      block('looks_seteffectto', { VALUE: 45 }, { EFFECT: 'GHOST' }),
      show,
      follow(
        ...onTable(place, 225),
        costume(x`${mine ? x`役` : x`3 - 役`} & '-' & ${{ variable: name }}`),
      ),
      hide,
    ],
  },
];
const countScripts: Script[] = [
  {
    blocks: [
      when('数える'),
      ...onTable(0, 0),
      ...['3', '2', '1'].flatMap((name) => [
        costume(name),
        show,
        play('count'),
        wait(0.7),
      ]),
      hide,
      given(
        x`${isScreen('台')} and カード = ''`,
        play('go'),
        set('動いている', 1),
      ),
    ],
  },
  whenTurned(0, 0),
  { blocks: [when('画面が変わった'), hide] },
];
const cardScripts: Script[] = [
  whenTurned(0, 0),
  {
    blocks: [
      when('カードが変わった'),
      ...onTable(0, 0),
      either(x`カード = ''`, [hide], [costume(x`言語 & '-' & カード`), show]),
    ],
  },
  { blocks: [when('画面が変わった'), given(x`not (${isScreen('台')})`, hide)] },
];

// ---------------------------------------------------------------- Putting it together

export interface Built {
  readonly project: Record<string, unknown>;
  readonly assets: ReadonlyMap<string, Buffer>;
}

export function createProject({ first }: Variant): Built {
  const assets = new Map<string, Buffer>();
  const keep = (data: Buffer, format: string) => {
    const assetId = createHash('md5').update(data).digest('hex');
    const md5ext = `${assetId}.${format}`;
    assets.set(md5ext, data);
    return { assetId, md5ext, dataFormat: format };
  };
  const picture = (name: string, svg: string, scale = 1) => {
    const [, width = 0, height = 0] = (
      /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? []
    ).map(Number);
    if (!width || !height) throw new Error(`No size: ${name}`);
    return {
      name,
      ...keep(Buffer.from(svg), 'svg'),
      bitmapResolution: scale,
      rotationCenterX: width / 2,
      rotationCenterY: height / 2,
    };
  };
  const sound = (name: string, tones: readonly Tone[], loudness?: number) => {
    const { data, rate, sampleCount } = wav(tones, loudness);
    return { name, ...keep(data, 'wav'), format: '', rate, sampleCount };
  };
  const tone = (name: string) => {
    const { data, rate, sampleCount } = shepard(0.12);
    return { name, ...keep(data, 'wav'), format: '', rate, sampleCount };
  };
  const known = {
    variables: new Set(Object.keys(VARIABLES)),
    lists: new Set(LISTS),
    messages: new Set([...MESSAGES, 'はじめる']),
  };
  type Picture = ReturnType<typeof picture>;
  type Sound = ReturnType<typeof sound>;
  const inBoth = (
    draw: (language: Language) => readonly (readonly [string, string])[],
  ): Picture[] =>
    LANGUAGES.flatMap((language) =>
      draw(language).map(([name, svg]) => picture(`${language}-${name}`, svg)),
    );
  let layer = 0;
  const sprite = (
    name: string,
    scripts: readonly Script[],
    costumes: readonly Picture[],
    sounds: readonly Sound[] = [],
  ) => ({
    isStage: false,
    name,
    variables: {},
    lists: {},
    broadcasts: {},
    ...compile(scripts, known),
    currentCostume: 0,
    costumes,
    sounds,
    volume: 100,
    layerOrder: ++layer,
    visible: false,
    x: 0,
    y: 0,
    size: 100,
    direction: 90,
    draggable: false,
    rotationStyle: 'all around',
  });
  const screens: readonly (readonly [
    string,
    string,
    'title1' | 'title2' | 'title3' | 'titleA' | 'titleB',
    Device,
    Device,
  ])[] = [
    ['1', '①', 'title1', 1, 1],
    ['2', '②', 'title2', 1, 1],
    ['3', '③', 'title3', 1, 2],
    ['A', 'A', 'titleA', 2, 1],
    ['B', 'B', 'titleB', 2, 2],
  ];
  const digits = [1, 2].flatMap((player) =>
    Array.from({ length: TO_WIN + 1 }, (_, value) =>
      picture(
        `${player}-${value}`,
        art.digit(String(value), art.COLOURS[player as Device][2], 60),
      ),
    ),
  );
  const { blocks, comments } = compile(stageScripts(), known);
  const config = {
    // In step with the display. A pace of its own drifts against it, and some devices slow such a timer down.
    framerate: 0,
    width: art.STAGE.width,
    height: art.STAGE.height,
  };
  const stage = {
    isStage: true,
    name: 'Stage',
    variables: Object.fromEntries(
      Object.entries({ ...VARIABLES, 最初の画面: first }).map(
        ([name, value]) => [name, [name, value]],
      ),
    ),
    lists: Object.fromEntries(LISTS.map((name) => [name, [name, []]])),
    broadcasts: Object.fromEntries(
      [...known.messages].map((name) => [name, name]),
    ),
    blocks,
    comments: {
      ...comments,
      // TurboWarp reads the size and the pace of the stage from this comment.
      config: {
        blockId: null,
        x: 760,
        y: 40,
        width: 350,
        height: 170,
        minimized: false,
        text: `Configuration for https://turbowarp.org/\nYou can move, resize, and minimize this comment, but don't edit it by hand. This comment can be deleted to remove the stored settings.\n${JSON.stringify(config)} // _twconfig_`,
      },
    },
    currentCostume: 0,
    costumes: [
      picture('白', art.blank),
      picture('台1', art.table(1)),
      picture('台2', art.table(2)),
      picture('台1逆', art.table(1, true)),
      picture('台2逆', art.table(2, true)),
    ],
    sounds: [
      sound('read', [{ pitch: 659.26, seconds: 0.5 }]),
      sound('all read', [
        { pitch: 523.25, seconds: 1 },
        { pitch: 659.26, seconds: 1 },
        { pitch: 783.99, seconds: 1 },
      ]),
      sound('connected 1', connectedNotes('show')),
      sound('connected 2', connectedNotes('read')),
    ],
    volume: 100,
    layerOrder: 0,
    tempo: 60,
    videoTransparency: 50,
    videoState: 'off',
    textToSpeechLanguage: null,
  };
  const targets = [
    stage,
    sprite(
      '案内',
      guideScripts,
      inBoth((language) => [
        ...screens.map(
          ([name, sign, title, you, showing]) =>
            [
              name,
              art.guide(
                language,
                sign,
                words[language].page[title],
                you,
                showing,
              ),
            ] as const,
        ),
        ['向かい合わせ', art.faceIntro(language)],
        ['失敗', art.failed(language)],
      ]),
    ),
    sprite(
      'ようす',
      watchScripts(),
      inBoth((language) => {
        const { page, faceAlign, faceTurn, faceBoth, faceReady, faceJoining } =
          words[language];
        const facing = (
          sees: boolean,
          isSeen: boolean,
          help: readonly string[],
          title = page.align,
        ) => art.facing(language, sees, isSeen, help, title);
        return [
          ['見える0', facing(false, false, faceAlign)],
          ['見える1', facing(true, false, faceTurn)],
          ['互い', facing(true, true, faceBoth)],
          ['用意', facing(true, true, faceReady)],
          ['つなぐ', facing(true, true, faceJoining, page.faceDone)],
        ];
      }),
    ),
    sprite('番号のQRコード', statusScripts, [picture('blank', art.puck)]),
    sprite('QRコード', codeScripts, [
      picture('address', art.address(READER_ADDRESS)),
      picture('empty', art.empty),
    ]),
    sprite('大きく', sizeScripts(1, -8), [picture('＋', art.corner('＋', 32))]),
    sprite('小さく', sizeScripts(-1, -46), [picture('−', art.corner('−', 32))]),
    sprite('得点（自分）', scoreScripts('自分の点', -140, true), digits),
    sprite('得点（相手）', scoreScripts('相手の点', 140, false), digits),
    sprite('矢印', arrowScripts, [picture('arrow', art.arrow)]),
    sprite('マレット', malletScripts, [
      picture('1', art.mallet(1)),
      picture('2', art.mallet(2)),
    ]),
    sprite(
      'パック',
      puckScripts(),
      [picture('puck', art.puck)],
      [
        sound('hit', [{ pitch: 1050, seconds: 0.12 }]),
        sound('wall', [{ pitch: 420, seconds: 0.08 }], 0.5),
        sound('won', [
          { pitch: 784, seconds: 0.3 },
          { pitch: 1046.5, seconds: 0.3, at: 0.12 },
          { pitch: 1318.5, seconds: 0.6, at: 0.24 },
        ]),
        sound('lost', [
          { pitch: 523, seconds: 0.3 },
          { pitch: 392, seconds: 0.6, at: 0.16 },
        ]),
      ],
    ),
    sprite(
      'カウント',
      countScripts,
      ['3', '2', '1'].map((name) =>
        picture(name, art.digit(name, '#fff', 160)),
      ),
      [
        sound('count', [{ pitch: 523.25, seconds: 0.2 }], 0.6),
        sound('go', [{ pitch: 1046.5, seconds: 0.5 }]),
      ],
    ),
    sprite(
      'カード',
      cardScripts,
      inBoth((language) => {
        const { page, placing } = words[language];
        return [
          ['はじめ', art.card(page.hockey, placing)],
          ['勝ち', art.card(page.youWin)],
          ['負け', art.card(page.youLose)],
          ['終わり', art.card(page.otherLeft)],
        ];
      }),
    ),
    sprite(
      'ボタン',
      buttonScripts,
      inBoth((language) => {
        const { page, first: back, start } = words[language];
        return [
          ['1', art.button(page.pressAtA)],
          ['2', art.button(page.pressAtB)],
          ['向かい合わせ', art.button(page.start)],
          ['合わせる', art.button(page.connectNow)],
          ['失敗', art.button(back)],
          ['はじめ', art.button(start)],
          ['勝ち', art.button(page.playAgain)],
          ['負け', art.button(page.playAgain)],
          ['終わり', art.button(back)],
        ];
      }),
    ),
    sprite('戻る', backScripts, [picture('back', art.corner('←', 44))]),
    sprite('上下を逆に', turnScripts, [picture('turn', art.turnTable)]),
    sprite(
      '役割を交代',
      swapScripts,
      inBoth((language) => {
        const { switchTo } = words[language];
        return [
          ['1', art.corner(switchTo('A'), 232)],
          ['2', art.corner(switchTo('A'), 232)],
          ['A', art.corner(switchTo('②'), 232)],
        ];
      }),
    ),
    sprite(
      'カメラを切り替え',
      cameraScripts,
      LANGUAGES.map((language) =>
        picture(language, art.corner(words[language].turnCamera, 144)),
      ),
    ),
    sprite(
      '無限音階',
      toneScripts,
      [picture('blank', art.puck)],
      [tone('無限音階1'), tone('無限音階2')],
    ),
    ...(
      [
        ['上', 0, x`ステージの高さ / 2 - ${art.EDGE / 2}`],
        ['下', 0, x`${art.EDGE / 2} - ステージの高さ / 2`],
        ['左', x`${art.EDGE / 2} - ステージの幅 / 2`, 0],
        ['右', x`ステージの幅 / 2 - ${art.EDGE / 2}`, 0],
      ] as const
    ).map(([side, toX, toY]) =>
      sprite(`枠の${side}`, edgeScripts(toX, toY), [
        ...Object.entries(art.EDGE_COLOURS).map(([name, colour]) =>
          picture(
            name,
            toX === 0
              ? art.edge(WIDEST, art.EDGE, colour)
              : art.edge(art.EDGE, TALL, colour),
          ),
        ),
      ]),
    ),
  ];
  return {
    project: {
      targets,
      monitors: [
        {
          id: '読み取り',
          mode: 'large',
          opcode: 'data_variable',
          params: { VARIABLE: '読み取り' },
          spriteName: null,
          value: '',
          width: 0,
          height: 0,
          // Counted on a stage of 480 by 360 in the middle of this one, as TurboWarp loads it.
          x: 8 + (480 - art.STAGE.width) / 2,
          y: 294 + (360 - art.STAGE.height) / 2,
          visible: false,
          sliderMin: 0,
          sliderMax: 100,
          isDiscrete: true,
        },
      ],
      extensions: [
        'translate',
        TEMPORARY,
        VIBRATION,
        WINDOW,
        RUNTIME,
        TEXT,
        NAVIGATOR,
        WEBRTC,
        CAMERA,
        ZXING,
        DISPLAY,
        PAIRING,
      ],
      meta: {
        semver: '3.0.0',
        vm: '11.3.0',
        agent: 'turbowarp-webrtc-qrcode-pairing-app',
      },
    },
    assets,
  };
}
