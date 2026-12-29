import { writeFileSync } from 'node:fs';
import { root, buildHtml } from './project.mjs';

const html = buildHtml();
writeFileSync(new URL('AetherVectra_Studio.html', root), html, 'utf8');
console.log('Built AetherVectra_Studio.html (' + Buffer.byteLength(html) + ' bytes).');
