import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const project = new URL('../../', import.meta.url);
const destination = new URL('public/hero/', project);
const anton = new URL('node_modules/@fontsource/anton/', project);
const heroFile = (name) => new URL(name, destination);

// Readers of the local preview can keep using the previous complete file during a rebuild.
async function writeOutput(name, data) {
  const file = heroFile(name);
  const bytes = Buffer.from(data);
  const previous = await readFile(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (previous?.equals(bytes)) return;
  const temporary = heroFile('.' + randomUUID() + '.tmp');
  try {
    await writeFile(temporary, bytes);
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

await mkdir(destination, { recursive: true });
const [dots, portrait, font, fontLicense, threeLicense, template, bundle] = await Promise.all([
  readFile(heroFile('bust.bin')),
  readFile(heroFile('portrait.webp')),
  readFile(new URL('files/anton-latin-400-normal.woff2', anton)),
  readFile(new URL('LICENSE', anton), 'utf8'),
  readFile(new URL('node_modules/three/LICENSE', project), 'utf8'),
  readFile(new URL('./standalone.template.html', import.meta.url), 'utf8'),
  build({
    absWorkingDir: fileURLToPath(project),
    entryPoints: ['scripts/portrait/standalone-entry.js'],
    bundle: true,
    write: false,
    outfile: 'standalone.js',
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'eof',
    define: { 'import.meta.env.BASE_URL': '"/"', 'process.env.NODE_ENV': '"production"' },
  }),
]);

const assets = {
  embedded: { dots: dots.toString('base64'), photo: 'data:image/webp;base64,' + portrait.toString('base64') },
  fontUrl: 'data:font/woff2;base64,' + font.toString('base64'),
};
const sizes = { dots: dots.length, photo: portrait.length, font: font.length };
const sections = {
  STYLES: bundle.outputFiles.find((file) => file.path.endsWith('.css')).text,
  SCRIPT: bundle.outputFiles.find((file) => file.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script'),
  LICENSES: fontLicense + '\n\nThree.js\n' + threeLicense,
};
function edition(options) {
  const content = { ...sections, ASSETS: JSON.stringify(options) };
  return template.replace(/\/\* PORTRAIT_(STYLES|ASSETS|SCRIPT|LICENSES) \*\//g, (_, section) => content[section]);
}
const offline = edition(assets);

await Promise.all([
  writeOutput('anton-latin.woff2', font),
  writeOutput('Anton-OFL.txt', fontLicense),
  writeOutput('assets.json', JSON.stringify(sizes) + '\n'),
  writeOutput('index.html', edition({ assetBase: './' })),
  writeOutput('standalone.html', offline),
]);
console.log('Built public/hero/index.html and standalone.html (' + (Buffer.byteLength(offline) / 1048576).toFixed(2) + ' MiB embedded).');
