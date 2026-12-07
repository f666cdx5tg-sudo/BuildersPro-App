// Parses every inline <script> of the given .html files in one go (nothing runs).
// Prints "page: N inline scripts parsed" or the first error with its real line number. Exit 1 on any error.
const fs = require('fs'), vm = require('vm'), path = require('path');
let bad = 0;
for (const page of process.argv.slice(2)) {
  if (!fs.existsSync(page)) continue;
  const src = fs.readFileSync(page, 'utf8'), re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
  let m, n = 0;
  while ((m = re.exec(src))) {
    const attrs = m[1], body = m[2];
    if (/type=["'](?!text\/javascript|module)/.test(attrs) || !body.trim()) continue;
    n++;
    const start = m.index + m[0].indexOf('>') + 1, line = src.slice(0, start).split('\n').length;
    try { new vm.Script(body, { filename: path.basename(page), lineOffset: line - 1 }); }
    catch (e) {
      bad++;
      const at = (e.stack || '').split('\n')[0];
      console.log('FAIL ' + page + ': script starting at line ' + line + ' does not parse — ' + e.message + (at ? '  (' + at + ')' : ''));
    }
  }
  console.log('  ' + page.padEnd(16) + ' ' + n + ' inline scripts parsed');
}
process.exit(bad ? 1 : 0);
