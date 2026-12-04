// The contents of public files the offline cache keeps, read at build time. Their
// names stay the same when they change (a new app icon, say), so the service
// worker's version has to follow their contents as well as their names, or an
// installed copy would keep serving the old files from its cache.

import { readFileSync } from 'node:fs';

const PUBLIC = new URL('../public/', import.meta.url);

/** One string made of the given public files' bytes, for hashing. */
export const publicContents = (files) => files.map((f) => readFileSync(new URL(f, PUBLIC)).toString('base64')).join('|');
