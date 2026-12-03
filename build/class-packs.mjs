// Publishes the class packs in packs/ (repo root) beside the game, as files of
// their own: packs/index.json and one file per pack. They are never bundled, so
// a pack can be fixed without rebuilding the game's script, and a copy of the
// game that is already installed fetches the fix. The dev server serves the
// same addresses straight from the folder. Only the top-level .json files are
// published, with the translations of their questions in packs/i18n/<lang>/:
// packs/src holds their sources.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../packs', import.meta.url));
const NAME = /^[a-z0-9][a-z0-9._-]{0,79}\.json$/i;
/** Translations of the packs' questions, one folder per language: packs/i18n/<lang>/<pack>.json. */
const LANG = /^[a-z]{2}$/;

/** The pack files there are, by name. */
export const packFiles = (dir = DIR) => (existsSync(dir) ? readdirSync(dir).filter((f) => NAME.test(f)).sort() : []);

/** The translation files there are, as paths under packs/ ("i18n/zh/finance.json"). */
export const translationFiles = (dir = DIR) => {
  const root = join(dir, 'i18n');
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((l) => LANG.test(l))
    .sort()
    .flatMap((l) => packFiles(join(root, l)).map((f) => `i18n/${l}/${f}`));
};

/** @returns {import('vite').Plugin} */
export function classPacks(dir = DIR) {
  return {
    name: 'cthulhoo-class-packs',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/packs\/(?:i18n\/([a-z]{2})\/)?([^/?#]+)(?:[?#].*)?$/.exec(req.url ?? '');
        if (!m) return next();
        const file = NAME.test(m[2]) ? (m[1] ? join(dir, 'i18n', m[1], m[2]) : join(dir, m[2])) : '';
        if (!file || !existsSync(file)) {
          res.statusCode = 404;
          res.end('No such pack.');
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const f of [...packFiles(dir), ...translationFiles(dir)]) {
        const raw = readFileSync(join(dir, f), 'utf8');
        let source = raw;
        try {
          source = JSON.stringify(JSON.parse(raw));
        } catch (e) {
          this.error(`packs/${f} is not valid JSON: ${e instanceof Error ? e.message : e}`);
        }
        this.emitFile({ type: 'asset', fileName: `packs/${f}`, source });
      }
    },
  };
}
