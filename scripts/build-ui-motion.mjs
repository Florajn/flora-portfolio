/** Build a single-file offline copy without changing the ESM modules served by FLORA. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../lab/ui-motion/', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const uri = (mime, bytes) => 'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64');
const imports = {};
for (const file of fs.readdirSync(root).filter((f) => f.endsWith('.js'))) {
  const src = read(file).replace(/(from\s*["'])\.\//g, '$1motion/');
  imports['motion/' + file] = uri('text/javascript', src);
}
const images = ['body', 'lid']
  .map(
    (name) =>
      '<link rel="preload" as="image" id="art-' +
      name +
      '" href="' +
      uri('image/png', fs.readFileSync(path.join(root, name + '.png'))) +
      '">',
  )
  .join('\n');
const html = read('index.html')
  .replace('/favicon.svg', uri('image/svg+xml', read('../../favicon.svg')))
  .replace(
    'href="/#/development?category=prototype"',
    'href="https://www.flora-fxy.com/#/development?category=prototype"',
  )
  .replace(/<link rel="stylesheet" href="([^"]+)" \/>/g, (_, file) => '<style>' + read(file) + '</style>')
  .replace('</head>', () => images + '\n</head>')
  .replace(
    /<script type="module" src="\.\/main\.js"><\/script>/,
    () =>
      '<script type="importmap">' +
      JSON.stringify({ imports }) +
      '</script>\n<script type="module">import "motion/main.js"</script>\n<!-- ' +
      read('LUCIDE-LICENSE.txt') +
      ' -->',
  );
if (!html.includes('motion/main.js') || !html.includes('<style>')) throw Error('入口或样式缺失');
const dest = path.resolve(process.argv[2] || '.tmp/FLORALAB-游戏UI动效实验室.html');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, html);
console.log(dest, Buffer.byteLength(html), 'bytes', createHash('sha256').update(html).digest('hex'));
