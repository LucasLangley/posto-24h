#!/usr/bin/env node
// Gera as falas do POSTO 24H no ElevenLabs (texto → voz) a partir de historia.js.
// Cada fala vira sounds/voz/<chave>.mp3, com filtro de telefone (central, orelhão) ou de vidro (cliente).
//
// Uso (PowerShell, na pasta posto24h):
//   $env:ELEVENLABS_API_KEY = "sua-chave"     # fica só no seu terminal
//   node tools/vozes.mjs listar               # mostra as vozes da sua conta
//   node tools/vozes.mjs plano                # mostra as falas e quantos caracteres (créditos) vai gastar
//   node tools/vozes.mjs gerar                # gera o que ainda não existe
//   node tools/vozes.mjs gerar --refazer      # gera tudo de novo
// Escolher vozes (opcional): $env:VOZ_CENTRAL, $env:VOZ_VALDIR, $env:VOZ_CLIENTE, $env:VOZ_ANTONIO = "<voice_id>"
// Sem isso, o script escolhe pelas etiquetas das vozes da conta (gênero e idade).

import { mkdir, writeFile, readdir, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'sounds', 'voz'), RAW = join(OUT, 'raw');
const { CENTRAL, FALAS } = await import(pathToFileURL(join(ROOT, 'historia.js')).href);
const API = 'https://api.elevenlabs.io/v1';
const MODEL = process.env.ELEVEN_MODEL || 'eleven_v4';
// vozes que são personagens de outro projeto (Casamy) e não entram no jogo
const RESERVADAS = (process.env.VOZES_RESERVADAS || 'RGymW84CSmfVugnA5tvA,WFSxKvz27RguNRD3Phoq').split(',');

// papel de cada fala, ajuste de voz e filtro do ffmpeg
const PAPEIS = {
  central: { quer: { gender: 'female', age: 'middle' }, set: { stability: 0.55, similarity_boost: 0.75, style: 0.1 }, fx: 'highpass=f=350,lowpass=f=3200,acompressor=threshold=-18dB:ratio=4,volume=1.4' },
  valdir: { quer: { gender: 'male', age: 'young' }, set: { stability: 0.3, similarity_boost: 0.8, style: 0.4 }, fx: 'highpass=f=300,lowpass=f=3000,aecho=0.6:0.5:60:0.25,volume=1.4' },
  cliente: { quer: { gender: 'male', age: 'middle' }, set: { stability: 0.25, similarity_boost: 0.8, style: 0.5 }, fx: 'lowpass=f=1600,aecho=0.7:0.6:25:0.2,volume=1.6' },
  antonio: { quer: { gender: 'male', age: 'old' }, set: { stability: 0.6, similarity_boost: 0.75, style: 0.15 }, fx: 'volume=1.2' },
};
const FALAS_TODAS = [
  ...CENTRAL.ok.map((f) => ({ chave: f.chave, texto: f.texto, papel: 'central' })),
  ...CENTRAL.falso.map((f) => ({ chave: f.chave, texto: f.texto, papel: 'central' })),
  { chave: 'cliente1', texto: FALAS.cliente1.texto, papel: 'cliente' },
  { chave: 'cliente2', texto: FALAS.cliente2.texto, papel: 'cliente' },
  { chave: 'orelhao', texto: FALAS.orelhao.texto, papel: 'valdir' },
  { chave: 'final_bom', texto: FALAS.final_bom.texto, papel: 'antonio' },
  { chave: 'final_ruim', texto: FALAS.final_ruim.texto, papel: 'valdir' },
];

function chave() {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) { console.error('Falta a chave. No PowerShell:  $env:ELEVENLABS_API_KEY = "sua-chave"'); process.exit(1); }
  return k;
}
const existe = (p) => access(p).then(() => true, () => false);
async function vozesDaConta() {
  const r = await fetch(`${API}/voices`, { headers: { 'xi-api-key': chave() } });
  if (!r.ok) throw new Error(`GET /voices → HTTP ${r.status} ${await r.text()}`);
  return (await r.json()).voices;
}
function escolher(vozes, papel) {
  const env = process.env[`VOZ_${papel.toUpperCase()}`];
  if (env) return vozes.find((v) => v.voice_id === env) ?? { voice_id: env, name: env };
  const q = PAPEIS[papel].quer;
  const nota = (v) => (v.labels?.gender === q.gender ? 2 : 0) + (v.labels?.age === q.age ? 1 : 0);
  return [...vozes].filter((v) => !RESERVADAS.includes(v.voice_id)).sort((a, b) => nota(b) - nota(a))[0];
}

async function listar() {
  for (const v of await vozesDaConta()) console.log(`${v.voice_id}  ${v.name.padEnd(22)} ${v.labels?.gender ?? '?'} · ${v.labels?.age ?? '?'} · ${v.labels?.accent ?? ''}`);
}
function plano() {
  let total = 0;
  for (const f of FALAS_TODAS) { total += f.texto.length; console.log(`${f.chave.padEnd(15)} [${f.papel}] ${f.texto}`); }
  console.log(`\n${FALAS_TODAS.length} falas · ${total} caracteres (≈ ${total} créditos no ElevenLabs)`);
}
async function gerar(refazer) {
  await mkdir(RAW, { recursive: true });
  const vozes = await vozesDaConta();
  const escolhidas = Object.fromEntries(Object.keys(PAPEIS).map((p) => [p, escolher(vozes, p)]));
  for (const [p, v] of Object.entries(escolhidas)) console.log(`${p}: ${v.name} (${v.voice_id})`);
  for (const f of FALAS_TODAS) {
    const dst = join(OUT, `${f.chave}.mp3`), raw = join(RAW, `${f.chave}.mp3`);
    if (!refazer && (await existe(dst))) { console.log(`${f.chave}: já existe`); continue; }
    const r = await fetch(`${API}/text-to-speech/${escolhidas[f.papel].voice_id}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': chave(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      // language_code só é aceito nos modelos flash/turbo/v3; o multilingual detecta o português sozinho
      body: JSON.stringify({ text: f.texto, model_id: MODEL, ...(/flash|turbo|v3|v4/.test(MODEL) ? { language_code: 'pt' } : {}), voice_settings: PAPEIS[f.papel].set }),
    });
    if (!r.ok) { console.error(`${f.chave}: HTTP ${r.status} ${await r.text()}`); if (r.status === 401 || r.status === 402) break; continue; }
    await writeFile(raw, Buffer.from(await r.arrayBuffer()));
    const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-ac', '1', '-af', PAPEIS[f.papel].fx, '-b:a', '64k', dst]);
    if (ff.status !== 0) { console.error(`${f.chave}: ffmpeg falhou ${ff.stderr}`); continue; }
    console.log(`${f.chave}: ok`);
  }
  // o jogo só tenta carregar o que está nesta lista
  const feitos = (await readdir(OUT)).filter((n) => n.endsWith('.mp3')).map((n) => n.slice(0, -4));
  await writeFile(join(OUT, 'index.json'), JSON.stringify(feitos));
  console.log(`\n${feitos.length} vozes prontas em sounds/voz/ (lista em index.json)`);
}

const [cmd, ...resto] = process.argv.slice(2);
const cmds = { listar, plano, gerar: () => gerar(resto.includes('--refazer')) };
if (!cmds[cmd]) console.log('Comandos: listar | plano | gerar [--refazer]');
else await Promise.resolve(cmds[cmd]()).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
