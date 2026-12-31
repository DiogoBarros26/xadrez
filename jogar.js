// Joga um lance na partida compartilhada (partida.json) e publica no GitHub.
//
// Uso:
//   node jogar.js prompt              mostra o prompt para a IA da vez
//   node jogar.js lance <lance>       aplica o lance (SAN ex.: Nf3, ou UCI ex.: g1f3), faz commit e push
//   node jogar.js lance <lance> --sem-publicar   aplica só no arquivo local
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const X = require('./engine.js');

const ARQ = path.join(__dirname, 'partida.json');
const LADO = { w: 'Brancas', b: 'Pretas' };

function lerPartida() {
  return JSON.parse(fs.readFileSync(ARQ, 'utf8'));
}

// Reconstrói a partida a partir da posição inicial e da lista de lances (UCI).
function reconstruir(d) {
  let st = X.parseFen(d.startFen);
  const hist = [st];
  const lances = [];
  for (const u of d.ucis) {
    const r = X.findMove(st, u);
    if (!r.move) throw new Error('Lance inválido em partida.json: ' + u);
    lances.push({ san: X.san(st, r.move), turn: st.turn, full: st.full });
    st = X.makeMove(st, r.move);
    hist.push(st);
  }
  return { st, hist, lances };
}

function textoLances(lances) {
  return lances.map((m, i) =>
    m.turn === 'w' ? m.full + '. ' + m.san : (i === 0 ? m.full + '... ' : '') + m.san).join(' ');
}

function prompt(d) {
  const { st, hist, lances } = reconstruir(d);
  const o = X.outcome(st, hist.map(X.key));
  if (o) return 'A partida terminou. Lances: ' + textoLances(lances);
  const legais = X.legalMoves(st);
  const ultimo = lances[lances.length - 1];
  const linhas = [
    'Estamos jogando uma partida de xadrez. Você joga com as ' + LADO[st.turn] + '.',
    'Brancas: ' + d.white + ' | Pretas: ' + d.black,
    '',
    'Lances até agora: ' + (lances.length ? textoLances(lances) : 'nenhum, a partida está começando.'),
  ];
  if (ultimo) linhas.push('Último lance das ' + LADO[ultimo.turn] + ': ' + ultimo.san);
  linhas.push(
    'Posição atual (FEN): ' + X.toFen(st),
    X.inCheck(st, st.turn) ? 'Seu rei está em xeque.' : '',
    'Seus lances legais: ' + legais.map((m) => X.san(st, m, legais)).join(', '),
    '',
    'Escolha o melhor lance e responda com apenas esse lance, em notação algébrica (SAN), exatamente como aparece na lista. Exemplo de resposta: Nf3');
  return linhas.join('\n');
}

function git(args) {
  return execFileSync('git', args, { cwd: __dirname, encoding: 'utf8' });
}

function lance(texto, publicar) {
  const d = lerPartida();
  const { st, hist } = reconstruir(d);
  if (X.outcome(st, hist.map(X.key))) throw new Error('A partida já terminou.');
  const r = X.findMove(st, texto);
  if (!r.move) throw new Error(r.error);
  const san = X.san(st, r.move);
  const quem = st.turn === 'w' ? d.white : d.black;
  const numero = st.full;

  d.ucis.push(X.uci(r.move));
  d.atualizado = new Date().toISOString();
  fs.writeFileSync(ARQ, JSON.stringify(d, null, 2) + '\n');
  console.log(numero + (st.turn === 'w' ? '. ' : '... ') + san + ' (' + quem + ') gravado em partida.json.');

  if (publicar) {
    const msg = 'Lance ' + numero + (st.turn === 'w' ? '.' : '...') + ' ' + san + ' (' + quem + ')';
    git(['add', 'partida.json']);
    git(['commit', '-m', msg, '-m', 'Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>']);
    git(['push']);
    console.log('Publicado no GitHub.');
  }

  const novo = reconstruir(d);
  if (!X.outcome(novo.st, novo.hist.map(X.key))) {
    console.log('\nPróximo: ' + (novo.st.turn === 'w' ? d.white : d.black) + ' (' + LADO[novo.st.turn] + ')');
  } else {
    console.log('\nA partida terminou.');
  }
}

const args = process.argv.slice(2);
const cmd = args[0];
try {
  if (cmd === 'prompt') {
    console.log(prompt(lerPartida()));
  } else if (cmd === 'lance' && args[1]) {
    lance(args[1], !args.includes('--sem-publicar'));
  } else {
    console.log('Uso: node jogar.js prompt | node jogar.js lance <lance> [--sem-publicar]');
    process.exitCode = 1;
  }
} catch (e) {
  console.error('Erro: ' + e.message);
  process.exitCode = 1;
}
