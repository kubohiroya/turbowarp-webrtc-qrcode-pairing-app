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

// A menu closes like any other: with Escape, with a click elsewhere, and once something was chosen.
const menus = document.querySelectorAll<HTMLDetailsElement>('details.more');
document.addEventListener('click', ({ target }) => {
  for (const menu of menus)
    if (
      !menu.contains(target as Node) ||
      (target as Element).closest('a') !== null
    )
      menu.open = false;
});
document.addEventListener('keydown', ({ key }) => {
  if (key !== 'Escape') return;
  for (const menu of menus)
    if (menu.open) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
});

drawShareCode();
