'use strict';

// Build the same portable document in Node and in the browser's Code panel.
// The template holds the original markup. A browser can inject extra DOM nodes,
// so saving the live document directly would produce a different program.
function assemblePage(shell, files) {
  const styleName = 'src/styles.css';
  const styles = '<style data-file="' + styleName + '">\n' + files.get(styleName) + '</style>';
  const encoded = shell.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const blocks = ['<template id="originalShell">' + encoded + '</template>'];

  for (const [path, contents] of files) {
    if (!/\.[jt]s$/.test(path)) continue;
    if (/<\/script\b/i.test(contents)) throw new Error('Closing tag in ' + path);
    const type = path.endsWith('.ts') ? ' type="text/plain"' : '';
    // The browser treats a literal closing script tag as the end of this block.
    const end = '</scr' + 'ipt>';
    blocks.push('<script' + type + ' data-file="' + path + '">\n' + contents + end);
  }
  return shell
    .replace('<!-- STYLES -->', () => styles)
    .replace('<!-- SCRIPTS -->', () => blocks.join('\n\n'));
}

if (typeof module === 'object' && module.exports) module.exports = assemblePage;
