'use strict';

// Inspect the same inline scripts that drive the live flight.
// No network access, external editor, or evaluation of pasted code is needed.
const sources = new Map();
const standalone = 'AetherVectra_Studio.html';

function rememberSource() {
  for (const node of document.querySelectorAll('script[data-file],style[data-file]')) {
    sources.set(node.dataset.file, node.textContent.replace(/^\n/, ''));
  }
  const shell = $('originalShell').content.textContent;
  sources.set('src/shell.html', shell);
  sources.set(standalone, assemblePage(shell, sources));
}

function saveSource(name, text) {
  const mime = name.endsWith('.html') ? 'text/html' : 'text/plain';
  const file = new Blob([text], { type: mime + ';charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name.split('/').pop();
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

function showSource() {
  openSheet('Source code', `
    <div class="sourceBar">
      <select id="sourceFile" aria-label="Source file"></select>
      <button id="copySource">Copy</button>
      <button id="saveSource" class="hot">Save file</button>
    </div>
    <div class="sourceInfo">
      <span id="sourceCount"></span>
      <span id="copyResult" role="status">Simulation paused</span>
    </div>
    <textarea id="sourceText" wrap="off" readonly spellcheck="false"
      aria-label="Selected source code"></textarea>
    <div class="sourceHint">Choose <b>Complete HTML</b> for a runnable copy.
      The build converts TypeScript to JavaScript for offline use.</div>
  `);
  $('modal').classList.add('reader');
  const picker = $('sourceFile');
  const panel = $('sourceText');
  picker.add(new Option('Complete HTML', standalone));
  for (const path of sources.keys()) {
    if (path !== standalone) picker.add(new Option(path, path));
  }
  picker.value = s.id >= 3 ? 'src/physics/transports.ts' : 'src/physics/' + ['quadcopter', 'helicopter', 'rocket'][s.id] + '.ts';

  function refresh() {
    const text = sources.get(picker.value);
    panel.value = text;
    panel.scrollTo(0, 0);
    put('sourceCount', text.trimEnd().split('\n').length.toLocaleString() + ' lines');
    put('copyResult', 'Simulation paused');
  }

  picker.onchange = refresh;
  $('saveSource').onclick = () => saveSource(picker.value, panel.value);
  $('copySource').onclick = async () => {
    try {
      await navigator.clipboard.writeText(panel.value);
      put('copyResult', 'Copied');
    } catch {
      // Some browsers restrict clipboard access on local HTML files.
      panel.focus();
      panel.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      put('copyResult', copied ? 'Copied' : 'Selected · press Ctrl+C or ⌘C');
    }
  };
  refresh();
}

$('source').onclick = showSource;
