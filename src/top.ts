import { translatePage } from './i18n.js';
import { faceScene, scene, tableScene } from './scene.js';
import { drawShareCode } from './share-code.js';

translatePage();

for (const [id, picture] of [
  ['rear-scene', scene(1, 1)],
  ['face-scene', faceScene()],
  ['table', tableScene()],
] as const) {
  const place = document.getElementById(id);
  if (place) place.innerHTML = picture;
}

drawShareCode();
