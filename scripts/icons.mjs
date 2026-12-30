// Erzeugt alle App-Icons aus einer Vorlage: node scripts/icons.mjs
import { existsSync } from 'node:fs';
import sharp from 'sharp';

const mark = (size, scale) => {
  const s = (size * scale) / 60, x = (size - 56 * s) / 2, y = (size - 60 * s) / 2;
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5">
    <path d="M28 3 51 16.5v27L28 57 5 43.5v-27Z" stroke="#C6F432"/>
    <path d="M21 18v24M21 18h9.5a5.7 5.7 0 0 1 0 11.5H21M27 29.5h5a6.2 6.2 0 0 1 0 12.5H21" stroke="#F5F5F5"/></g>`;
};
const svg = (size, scale) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <defs><radialGradient id="g" cx="30%" cy="0%" r="110%"><stop offset="0" stop-color="#232A22"/><stop offset=".6" stop-color="#0D110E"/><stop offset="1" stop-color="#080A09"/></radialGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>${mark(size, scale)}</svg>`);
const plain = (size, scale) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#080A09"/>${mark(size, scale)}</svg>`);

const jobs = [180, 192, 512].map((n) => sharp(svg(n, 0.58)).removeAlpha().png().toFile(`public/icons/icon-${n}.png`));
const assets = 'ios/App/App/Assets.xcassets';
if (existsSync(assets)) {
  jobs.push(sharp(svg(1024, 0.6)).removeAlpha().png().toFile(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`));
  for (const name of ['splash-2732x2732', 'splash-2732x2732-1', 'splash-2732x2732-2']) {
    jobs.push(sharp(plain(2732, 0.12)).removeAlpha().png().toFile(`${assets}/Splash.imageset/${name}.png`));
  }
}
await Promise.all(jobs);
