#!/usr/bin/env node
// Baixa texturas PBR CC0 do Poly Haven (1k, jpg) para posto24h/textures/<id>/{diff,nor,rough}.jpg
// Uso: node tools/texturas.mjs
// Licença: CC0 (https://polyhaven.com/license). Crédito opcional, mas vai na descrição da jam.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'textures');
const IDS = ['garage_floor', 'worn_tile_floor', 'worn_plaster_wall', 'worn_asphalt'];
const MAPS = { diff: ['Diffuse'], nor: ['nor_gl'], rough: ['Rough'] };
const UA = { 'User-Agent': 'posto24h-asset-fetch/1.0' };

for (const id of IDS) {
  const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA });
  if (!r.ok) { console.error(`${id}: API HTTP ${r.status}`); continue; }
  const files = await r.json();
  await mkdir(join(OUT, id), { recursive: true });
  for (const [out, keys] of Object.entries(MAPS)) {
    const key = keys.find((k) => files[k]);
    const url = key && files[key]['1k']?.jpg?.url;
    if (!url) { console.error(`${id}: sem mapa ${out}`); continue; }
    const dst = join(OUT, id, `${out}.jpg`);
    if (await access(dst).then(() => true, () => false)) { console.log(`${id}/${out}: já existe`); continue; }
    const f = await fetch(url, { headers: UA });
    if (!f.ok) { console.error(`${id}/${out}: HTTP ${f.status}`); continue; }
    const buf = Buffer.from(await f.arrayBuffer());
    await writeFile(dst, buf);
    console.log(`${id}/${out}.jpg  ${Math.round(buf.length / 1024)} KB`);
  }
}
