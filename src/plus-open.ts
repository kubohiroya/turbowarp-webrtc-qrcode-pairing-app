import { translatePage } from './i18n.js';
import { projectLinks, type Project } from './plus-links.js';

translatePage();

// The QR codes of the projects lead here, so that their address stays short and the player can move.
const { play } = projectLinks(
  document.body.dataset['project'] as Project,
  new URL('../..', location.href).href,
);
const link = document.querySelector<HTMLAnchorElement>('#open');
if (link) link.href = play;
location.replace(play);
