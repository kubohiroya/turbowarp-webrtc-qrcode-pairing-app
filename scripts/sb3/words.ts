// SPDX-License-Identifier: MPL-2.0
import { en as pageEn } from '../../src/messages-en.ts';
import { ja as pageJa } from '../../src/messages-ja.ts';

/** What stands in the pictures of the project. The words that the page also has come from there. */
export const words = {
  ja: {
    page: pageJa,
    switchTo: (screen: string) => `役割を交代（画面${screen}を開く）`,
    turnCamera: 'カメラを切り替え',
    failedHelp: [
      'カメラの使用を許可しているか、',
      '2台が同じWi-Fiにつながっているかを確かめて、',
      'もう一度試してください。',
    ],
    placing: [
      '黄色い線のある辺どうしを合わせて置くと、',
      '1つの台になります。線が手前にあるときは、',
      '右下の矢印のボタンで上下を逆にします。',
      '先に5点取った方の勝ちです。',
    ],
    faceIntro: [
      '2台とも青いボタンを押してから、',
      '画面どうしを向かい合わせてください。',
      '近づいて互いに読めると、自動でつながります。',
    ],
    faceAlign: ['画面どうしを、まっすぐ向かい合わせてください。'],
    faceTurn: [
      'この画面が相手のカメラに映るように、',
      '向きを合わせてください。',
    ],
    faceBoth: ['互いに読めました。', 'そのまま動かさないでください。'],
    faceReady: ['始めます。そのまま動かさないでください。'],
    faceJoining: [
      '自動でつないでいます。',
      'そのまま動かさずにお待ちください。',
    ],
    first: '最初の画面へ',
    start: 'はじめる',
  },
  en: {
    page: pageEn,
    switchTo: (screen: string) => `Switch roles (open screen ${screen})`,
    turnCamera: 'Switch camera',
    failedHelp: [
      'Check that the camera is allowed and that',
      'both devices are on the same Wi-Fi,',
      'and try again.',
    ],
    placing: [
      'Put the edges with the yellow lines',
      'together to make one table. If the line is at',
      'your end, turn it with the arrows below.',
      'The first to score 5 wins.',
    ],
    faceIntro: [
      'Press the blue button on both devices, and',
      'turn the screens to face each other. They',
      'connect once they can read each other.',
    ],
    faceAlign: ['Turn the two screens straight to each other.'],
    faceTurn: [
      'Turn this device so that the other',
      'camera sees this screen.',
    ],
    faceBoth: ['The devices can read each other.', 'Keep them still.'],
    faceReady: ['Starting. Please keep the devices still.'],
    faceJoining: ['Connecting by itself.', 'Please keep the devices still.'],
    first: 'Back to the first screen',
    start: 'Start',
  },
} as const;
export type Language = keyof typeof words;
export const LANGUAGES = ['ja', 'en'] as const;
