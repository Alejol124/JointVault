/**
 * Turns the images in src/assets/sample-photos/ into figure_photos rows for
 * the simulated backend. The file name says which figure it belongs to:
 *
 *   3.jpg            -> figure 3, catalog (primary) photo
 *   3-back.jpg       -> figure 3, extra photo
 *   12-1.png, 12-2.png -> figure 12; with no bare "12.png", the first name alphabetically is primary
 *
 * Vite finds the files at build time (import.meta.glob), so nothing is stored
 * in localStorage: the rows only keep the URL. See the README in that folder.
 */

import type { FigurePhoto } from "../../types/domain";

const files = import.meta.glob<string>("../../assets/sample-photos/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}", {
  eager: true,
  query: "?url",
  import: "default",
});

const NAME = /^(\d+)(?:[-_ ].*)?\.[a-z]+$/i;

export function samplePhotos(figureIds: number[]): FigurePhoto[] {
  const known = new Set(figureIds);
  const entries = Object.entries(files)
    .map(([path, url]) => {
      const file = path.split("/").pop() ?? path;
      const match = NAME.exec(file);
      return match ? { file, url, figureId: Number(match[1]), bare: /^\d+\.[a-z]+$/i.test(file) } : null;
    })
    .filter((e): e is NonNullable<typeof e> => e !== null && known.has(e.figureId))
    // A bare "<id>.jpg" goes first so it becomes the primary photo
    .sort((a, b) => a.figureId - b.figureId || Number(b.bare) - Number(a.bare) || a.file.localeCompare(b.file));

  const withPrimary = new Set<number>();
  return entries.map((e, i) => {
    const isPrimary = !withPrimary.has(e.figureId);
    withPrimary.add(e.figureId);
    return {
      id: i + 1,
      figure_id: e.figureId,
      storage_key: `sample/${e.file}`,
      is_primary: isPrimary,
      created_at: "2026-11-20T00:00:00.000Z",
      url: e.url,
    };
  });
}
