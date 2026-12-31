import { translatePage } from './i18n.js';
import { projectLinks, type Project } from './plus-links.js';
import { faceScene, scene, tableScene } from './scene.js';
import { drawShareCode } from './share-code.js';

translatePage();

const pictures: Record<string, string> = {
  rear: scene(1, 1),
  face: faceScene(),
  table: tableScene(),
};
for (const place of document.querySelectorAll<HTMLElement>('[data-scene]'))
  place.innerHTML = pictures[place.dataset['scene'] ?? ''] ?? '';

const root = new URL('.', location.href).href;
for (const link of document.querySelectorAll<HTMLAnchorElement>(
  'a[data-project]',
)) {
  const links = projectLinks(link.dataset['project'] as Project, root);
  link.href = links[link.dataset['link'] as keyof typeof links];
}

drawShareCode();
