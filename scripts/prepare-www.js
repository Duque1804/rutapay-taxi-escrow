const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'www');
const filesToCopy = [
  'index.html',
  'styles.css',
  'data.js',
  'auth.js',
  'app.js',
  'parking-data.js',
  'parking.js',
  'shell.js'
];

fs.mkdirSync(outDir, { recursive: true });

for (const file of filesToCopy) {
  const src = path.join(rootDir, file);
  const dest = path.join(outDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required web asset: ${src}`);
  }
  fs.copyFileSync(src, dest);
}

console.log('Prepared www/ bundle for Capacitor:', filesToCopy.join(', '));
