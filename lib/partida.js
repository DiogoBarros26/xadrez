// Estado compartilhado da partida: guardado no Upstash Redis (variáveis de ambiente
// UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN). Se o banco estiver vazio,
// começa a partir do partida.json do repositório.
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('../engine.js');

const KEY = 'xadrez:partida';
const PADRAO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'partida.json'), 'utf8'));

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error('Armazenamento indisponível.');
  return (await r.json()).result;
}

async function carregar() {
  const s = await redis(['GET', KEY]);
  if (s) return JSON.parse(s);
  return { startFen: PADRAO.startFen, ucis: PADRAO.ucis.slice(), white: PADRAO.white, black: PADRAO.black };
}

async function salvar(d) {
  await redis(['SET', KEY, JSON.stringify(d)]);
}

// Reconstrói a posição a partir da posição inicial e da lista de lances (UCI).
function reconstruir(d) {
  let st = X.parseFen(d.startFen);
  const hist = [st];
  for (const u of d.ucis) {
    const r = X.findMove(st, u);
    if (!r.move) throw new Error('Lance inválido no estado salvo: ' + u);
    st = X.makeMove(st, r.move);
    hist.push(st);
  }
  return { st, hist };
}

// Aplica um ou mais lances (SAN ou UCI, separados por espaço, com número de lance opcional)
// na partida d. Devolve null se deu certo, ou a mensagem de erro (d não é alterado nesse caso).
function aplicarTexto(d, texto) {
  if (d.resultado) return 'A partida já terminou.';
  texto = String(texto || '').trim();
  if (!texto) return 'Digite um lance, como e4 ou Nf3.';
  const tokens = texto.replace(/\{[^}]*\}/g, ' ').replace(/\d+\.+/g, ' ')
    .split(/\s+/).filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  if (!tokens.length) return 'Não encontrei nenhum lance no texto.';
  const estado = { startFen: d.startFen, ucis: d.ucis.slice() };
  for (const t of tokens) {
    let rec;
    try { rec = reconstruir(estado); } catch (e) { return e.message; }
    if (X.outcome(rec.st, rec.hist.map(X.key))) return 'A partida já terminou.';
    const r = X.findMove(rec.st, t);
    if (!r.move) return r.error;
    estado.ucis.push(X.uci(r.move));
  }
  d.ucis = estado.ucis;
  return null;
}

module.exports = { carregar, salvar, reconstruir, aplicarTexto };
