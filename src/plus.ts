import { translatePage } from './i18n.js';
import { projectLinks, type Project } from './plus-links.js';
import { faceScene, scene } from './scene.js';
import { drawShareCode } from './share-code.js';

translatePage();
drawShareCode();

const root = new URL('..', location.href).href;
for (const link of document.querySelectorAll<HTMLAnchorElement>(
  'a[data-project]',
)) {
  const links = projectLinks(link.dataset['project'] as Project, root);
  link.href = links[link.dataset['link'] as keyof typeof links];
}
for (const [id, picture] of [
  ['rear-scene', scene(1, 1)],
  ['face-scene', faceScene()],
] as const) {
  const place = document.getElementById(id);
  if (place) place.innerHTML = picture;
}
