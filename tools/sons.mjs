#!/usr/bin/env node
// Baixa sons CC0 do Freesound (a prévia pública em MP3), confere a licença na página de cada um,
// corta e comprime com ffmpeg para posto24h/sounds/<nome>.mp3. Escreve sounds/creditos.txt.
// Uso: node tools/sons.mjs
import { mkdir, writeFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'sounds'), RAW = join(OUT, 'raw');
const UA = { 'User-Agent': 'posto24h-asset-fetch/1.0' };
// nome: [página, segundos máx, fade de saída (loop)]
const SONS = {
  hum:      ['https://freesound.org/people/kyles/sounds/451918/', 20, true],
  grilos:   ['https://freesound.org/people/KikeVilaplana/sounds/436528/', 40, true],
  caminhao: ['https://freesound.org/people/Profispiesser/sounds/583278/', 14, false],
  rangido:  ['https://freesound.org/people/rambler52/sounds/455324/', 5, false],
  batida:   ['https://freesound.org/people/Ligidium/sounds/193873/', 4, false],
  passos:   ['https://freesound.org/people/florianreichelt/sounds/459964/', 12, false],
  telefone: ['https://freesound.org/people/robotjay/sounds/275163/', 8, false],
  respira:  ['https://freesound.org/people/ShaneF91/sounds/386573/', 6, false],
  estatica: ['https://freesound.org/people/kyles/sounds/637826/', 12, true],
};

await mkdir(RAW, { recursive: true });
const creditos = [];
for (const [nome, [pagina, max, loop]] of Object.entries(SONS)) {
  const dst = join(OUT, `${nome}.mp3`);
  if (await access(dst).then(() => true, () => false)) { console.log(`${nome}: já existe`); continue; }
  const html = await (await fetch(pagina, { headers: UA })).text();
  if (!/creativecommons\.org\/publicdomain\/zero/i.test(html)) { console.error(`${nome}: página não confirma CC0, pulei (${pagina})`); continue; }
  let audio = html.match(/<meta property="og:audio" content="([^"]+)"/i)?.[1];
  if (audio) audio = audio.slice(audio.lastIndexOf('https://')); // a página às vezes cola o domínio duas vezes
  if (audio && !audio.startsWith('https://cdn.freesound.org/')) { console.error(`${nome}: prévia fora do CDN do Freesound, pulei`); continue; }
  const titulo = html.match(/<meta property="og:title" content="([^"]+)"/i)?.[1] ?? nome;
  if (!audio) { console.error(`${nome}: não achei o MP3 de prévia`); continue; }
  const r = await fetch(audio, { headers: UA });
  if (!r.ok) { console.error(`${nome}: HTTP ${r.status}`); continue; }
  const raw = join(RAW, `${nome}.mp3`);
  await writeFile(raw, Buffer.from(await r.arrayBuffer()));
  const af = loop ? `afade=t=in:d=0.5,areverse,afade=t=in:d=1.5,areverse` : 'anull';
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-t', String(max), '-ac', '1', '-ar', '44100', '-af', af, '-b:a', '80k', dst]);
  if (ff.status !== 0) { console.error(`${nome}: ffmpeg falhou ${ff.stderr}`); continue; }
  creditos.push(`${nome}: "${titulo}" — ${pagina} (CC0)`);
  console.log(`${nome}: ok (${titulo})`);
}
if (creditos.length) await writeFile(join(OUT, 'creditos.txt'), creditos.join('\n') + '\n', { flag: 'a' });
