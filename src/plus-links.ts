/** The projects made of blocks, as `scripts/build-sb3.ts` names them. */
export type Project = 'air-hockey' | 'air-hockey-reader' | 'air-hockey-face';

const EDITOR = 'https://kubohiroya.github.io/turbowarp-plus-editor/';

/** `root` is the address of the top page of this app. */
export function projectLinks(
  project: Project,
  root: string,
): { play: string; edit: string; download: string } {
  const download = new URL(`downloads/${project}.sb3`, root).href;
  const query = `project_url=${encodeURIComponent(download)}`;
  return {
    play: `${EDITOR}embed.html?autoplay&${query}`,
    edit: `${EDITOR}editor.html?${query}`,
    download,
  };
}
