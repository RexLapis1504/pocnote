// Copy the engine page (editor and Python) from ../web into public/, so the web and desktop builds carry it.
const fs = require('fs');
const path = require('path');
for (const f of ['engine.html', 'pyworker.js']) {
  fs.copyFileSync(path.join(__dirname, '..', '..', 'web', f), path.join(__dirname, '..', 'public', f));
}
console.log('Engine copied into public/.');
