#!/usr/bin/env node
// Gera os modelos 3D do POSTO 24H na API do Tripo (v3) e baixa os GLB em posto24h/models/.
//
// Uso (PowerShell, na pasta posto24h):
//   $env:TRIPO_API_KEY = "tsk_..."          # a chave fica só no seu terminal
//   node tools/tripo.mjs saldo               # mostra o saldo da conta da API
//   node tools/tripo.mjs plano               # lista o que vai gerar e o custo estimado (não gasta nada)
//   node tools/tripo.mjs gerar               # gera tudo que ainda não existe em models/
//   node tools/tripo.mjs gerar figura bomba  # gera só esses
//   node tools/tripo.mjs gerar figura --refazer   # gera de novo mesmo que já exista
//   node tools/tripo.mjs otimizar            # comprime os GLB pra web (meshopt + webp 1024)
//
// Docs: https://developers.tripo3d.ai/en/docs/quick-start (lido em 01/12/2026)

import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://openapi.tripo3d.ai/v3';
const MODEL = 'v3.1-20260211';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'models');
const RAW = join(OUT, 'raw');
const PREV = join(OUT, 'previews');
const MANIFEST = join(OUT, 'manifest.json');
const CONCORRENCIA = 3;   // o limite da conta é 10; 3 é folgado
const POLL_MS = 3000;     // a doc pede 1–2 s; 3 s com várias tarefas fica abaixo de 1 req/s

const NEG = 'cartoon, toy, stylized, low quality, floating parts, base plate, pedestal, text, logo, watermark';
const REAL = 'photorealistic game asset, realistic PBR materials, worn and dirty, night-time gas station in rural Brazil';

// face_limit pensado pra web (o jogo inteiro tem que caber em poucos MB)
const ASSETS = {
  figura: {
    face_limit: 20000,
    prompt: 'Unnaturally tall and thin humanoid figure standing perfectly still, very long arms hanging down past the knees, slightly hunched shoulders, wearing a filthy faded dark grey work jumpsuit, bare pale waxy skin, smooth face with hollow black eye sockets and no nose, full body, neutral standing pose with arms slightly away from the body. ' + REAL,
  },
  bomba: {
    face_limit: 10000,
    prompt: 'Old fuel dispenser pump from a Brazilian gas station, red and white painted sheet metal, small digital price display with green numbers, two fuel nozzles hanging in holsters with black rubber hoses, scratches, rust spots, grime, standalone object. ' + REAL,
  },
  orelhao: {
    face_limit: 8000,
    prompt: 'Brazilian public payphone booth called orelhao: a large orange fiberglass egg-shaped acoustic hood open at the front, mounted on a grey metal pole, with a grey public telephone and handset inside, faded and weathered, standalone object. ' + REAL,
  },
  balcao: {
    face_limit: 8000,
    prompt: 'Convenience store checkout counter, about 2 meters long, wood-laminate front panel with scuffs, dark countertop, old cash register on top, small candy rack, standalone object. ' + REAL,
  },
  geladeira: {
    face_limit: 10000,
    prompt: 'Commercial convenience store beverage refrigerator with three glass doors, rows of soda bottles and cans inside with generic unbranded labels, cold white interior light, fingerprints on glass, standalone object. ' + REAL,
  },
  cafe: {
    face_limit: 5000,
    prompt: 'Commercial coffee machine for a convenience store, brushed stainless steel and black plastic, two glass coffee pots on warmers, small red power light, coffee stains, standalone object. ' + REAL,
  },
  carro: {
    face_limit: 15000,
    prompt: 'Old compact four-door hatchback car from the early 2000s, generic unbranded design, dark blue paint faded by sun, dusty windows, small dents, standalone vehicle, no license plate. ' + REAL,
  },
  caminhao: {
    face_limit: 18000,
    prompt: 'Old medium cargo truck with a closed rectangular box trailer, generic unbranded design, white cab with rust streaks, dirty mud flaps, standalone vehicle. ' + REAL,
  },
  cadeira: {
    face_limit: 3000,
    prompt: 'Cheap white plastic monobloc chair, stained and slightly yellowed, standalone object. ' + REAL,
  },
  extintor: {
    face_limit: 3000,
    prompt: 'Red fire extinguisher with black hose and pressure gauge, wall-mounted bracket, scratched paint, standalone object. ' + REAL,
  },
};
const CUSTO_EST = 0.2; // US$ por modelo com textura padrão (developers.tripo3d.ai/en/pricing, 01/12/2026)

// ------------------------------------------------------------------ utilidades
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const existe = (p) => access(p).then(() => true, () => false);
function chave() {
  const k = process.env.TRIPO_API_KEY;
  if (!k) {
    console.error('Falta a chave. No PowerShell:  $env:TRIPO_API_KEY = "sua-chave"   (crie em https://developers.tripo3d.ai/en/keys)');
    process.exit(1);
  }
  return k;
}
async function api(path, { method = 'GET', body } = {}) {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${chave()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429) { // limite de taxa ou de concorrência
      const espera = (Number(r.headers.get('retry-after')) || 5) * 1000;
      console.log(`  limite da API, esperando ${espera / 1000}s…`);
      await sleep(espera); continue;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.code !== 0) throw new Error(`${method} ${path} → HTTP ${r.status} code=${j.code} ${j.message || j.error_message || ''}`.trim());
    return j.data;
  }
  throw new Error(`${method} ${path}: limite da API excedido 5 vezes`);
}
async function baixar(url, destino) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download falhou: HTTP ${r.status}`);
  await writeFile(destino, Buffer.from(await r.arrayBuffer()));
}
async function lerManifest() { try { return JSON.parse(await readFile(MANIFEST, 'utf8')); } catch { return {}; } }

// ------------------------------------------------------------------ comandos
async function saldo() {
  const d = await api('/account/balance');
  console.log(`Saldo: ${d.balance} créditos (US$ ${d.balance_amount}) · reservado: ${d.frozen} (US$ ${d.frozen_amount})`);
}

async function alvos(nomes, refazer) {
  const pedidos = nomes.length ? nomes : Object.keys(ASSETS);
  const desconhecidos = pedidos.filter((n) => !ASSETS[n]);
  if (desconhecidos.length) { console.error(`Não conheço: ${desconhecidos.join(', ')}. Opções: ${Object.keys(ASSETS).join(', ')}`); process.exit(1); }
  const lista = [];
  for (const n of pedidos) if (refazer || !(await existe(join(RAW, `${n}.glb`)))) lista.push(n);
  return lista;
}

async function plano(nomes, refazer) {
  const lista = await alvos(nomes, refazer);
  if (!lista.length) return console.log('Nada pra gerar: todos já existem em models/raw/. Use --refazer pra gerar de novo.');
  for (const n of lista) console.log(`- ${n.padEnd(10)} até ${String(ASSETS[n].face_limit).padStart(5)} faces`);
  console.log(`\n${lista.length} modelo(s) · estimativa ~US$ ${(lista.length * CUSTO_EST).toFixed(2)} (texto→3D com textura padrão; o valor real vem em cost_amount)`);
}

async function gerarUm(nome, manifest) {
  const a = ASSETS[nome];
  const body = { prompt: a.prompt, negative_prompt: NEG, model: MODEL, texture: true, pbr: true, texture_quality: 'standard', face_limit: a.face_limit, auto_size: true };
  const { task_id } = await api('/generation/text-to-model', { method: 'POST', body });
  console.log(`[${nome}] tarefa ${task_id} criada`);
  let ultimo = -1;
  for (;;) {
    await sleep(POLL_MS);
    const t = await api(`/tasks/${task_id}`);
    if (t.status === 'success') {
      const out = t.output || {};
      if (!out.model_url) throw new Error(`[${nome}] terminou sem model_url`);
      await baixar(out.model_url, join(RAW, `${nome}.glb`)); // a URL expira rápido: baixa na hora
      if (out.rendered_image_url) {
        const ext = (out.rendered_image_url.split('?')[0].match(/\.(png|jpe?g|webp)$/i) || [, 'webp'])[1];
        await baixar(out.rendered_image_url, join(PREV, `${nome}.${ext}`)).catch(() => {});
      }
      manifest[nome] = { task_id, model: MODEL, face_limit: a.face_limit, credits: t.credits_consumed, usd: t.cost_amount, gerado_em: new Date().toISOString() };
      await writeFile(MANIFEST, JSON.stringify(manifest, null, 2));
      console.log(`[${nome}] pronto → models/raw/${nome}.glb  (US$ ${t.cost_amount ?? '?'})`);
      return;
    }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(t.status)) throw new Error(`[${nome}] ${t.status}: ${t.error_code ?? ''} ${t.error_message ?? ''}`);
    if (t.progress !== ultimo) { ultimo = t.progress; console.log(`[${nome}] ${t.status} ${t.progress ?? 0}%`); }
  }
}

async function gerar(nomes, refazer) {
  chave();
  await mkdir(RAW, { recursive: true }); await mkdir(PREV, { recursive: true });
  const lista = await alvos(nomes, refazer);
  if (!lista.length) return console.log('Nada pra gerar: todos já existem. Use --refazer pra gerar de novo.');
  const s = await api('/account/balance');
  await plano(nomes, refazer);
  const precisa = lista.length * CUSTO_EST;
  console.log(`Saldo da API: US$ ${s.balance_amount}`);
  if (Number(s.balance_amount) < CUSTO_EST) {
    console.error(`\nSem saldo na conta da API. Adicione crédito em https://developers.tripo3d.ai (Billing) e rode de novo.`);
    process.exitCode = 1; return;
  }
  if (Number(s.balance_amount) < precisa) console.log(`Atenção: o saldo pode não dar pra todos (precisa ~US$ ${precisa.toFixed(2)}). Gero até acabar.`);
  const manifest = await lerManifest();
  const fila = [...lista], erros = [];
  async function trabalhador() {
    while (fila.length) {
      const n = fila.shift();
      try { await gerarUm(n, manifest); } catch (e) {
        erros.push(n); console.error(String(e.message || e));
        if (/code=2010/.test(String(e.message))) { erros.push(...fila.splice(0)); console.error('Saldo acabou: parei a fila.'); }
      }
      await sleep(1100); // não passar de 1 criação por segundo
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCORRENCIA, lista.length) }, trabalhador));
  await saldo();
  if (erros.length) { console.error(`\nFalharam: ${erros.join(', ')} (tarefa que falha não é cobrada). Rode de novo pra tentar só esses.`); process.exitCode = 1; }
  else console.log('\nTudo gerado. Próximo passo: node tools/tripo.mjs otimizar');
}

// itens vistos de perto ficam com textura 2048; o resto, 1024 (o jogo inteiro precisa abrir rápido)
const PERTO = ['balcao', 'bomba', 'cafe', 'cigarros', 'figura', 'freezer', 'geladeira', 'gondola', 'orelhao', 'kitilha'];
async function otimizar() {
  const { readdir } = await import('node:fs/promises');
  const nomes = (await readdir(RAW)).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
  let feitos = 0;
  for (const n of nomes) {
    const src = join(RAW, `${n}.glb`), dst = join(OUT, `${n}.glb`);
    const tam = PERTO.includes(n) ? '2048' : '1024';
    console.log(`otimizando ${n} (textura ${tam})…`);
    const r = spawnSync('npx', ['--yes', '@gltf-transform/cli', 'optimize', src, dst, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', tam], { stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) { console.error(`falhou em ${n}`); process.exitCode = 1; } else feitos++;
  }
  console.log(feitos ? `${feitos} modelo(s) prontos pro jogo em models/` : 'Nenhum GLB em models/raw/ ainda. Rode "gerar" antes.');
}

// ------------------------------------------------------------------ main
const [cmd, ...resto] = process.argv.slice(2);
const refazer = resto.includes('--refazer');
const nomes = resto.filter((a) => !a.startsWith('--'));
const cmds = { saldo, plano: () => plano(nomes, refazer), gerar: () => gerar(nomes, refazer), otimizar };
if (!cmds[cmd]) {
  console.log('Comandos: saldo | plano [nomes] | gerar [nomes] [--refazer] | otimizar');
  console.log(`Modelos: ${Object.keys(ASSETS).join(', ')}`);
} else {
  cmds[cmd]().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
}
