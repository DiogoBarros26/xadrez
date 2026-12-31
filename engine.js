// Regras do xadrez: geração de lances legais, SAN, FEN, fim de partida e avaliação.
// Casas: índice = coluna + 8 * fileira, com a1 = 0 e h8 = 63.
(function (root) {
  'use strict';

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const FILES = 'abcdefgh';
  const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const sqName = (s) => FILES[s & 7] + ((s >> 3) + 1);
  const sqFrom = (n) => FILES.indexOf(n[0]) + 8 * (parseInt(n[1], 10) - 1);
  const colorOf = (p) => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
  const other = (c) => (c === 'w' ? 'b' : 'w');

  function parseFen(fen) {
    const parts = String(fen).trim().split(/\s+/);
    const rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('FEN inválido: o tabuleiro precisa de 8 fileiras.');
    const board = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/[1-8]/.test(ch)) f += Number(ch);
        else if (/[pnbrqkPNBRQK]/.test(ch) && f < 8) board[(7 - r) * 8 + f++] = ch;
        else throw new Error('FEN inválido: caractere "' + ch + '" na fileira ' + (8 - r) + '.');
      }
      if (f !== 8) throw new Error('FEN inválido: a fileira ' + (8 - r) + ' não tem 8 casas.');
    }
    if (board.filter((p) => p === 'K').length !== 1 || board.filter((p) => p === 'k').length !== 1) {
      throw new Error('FEN inválido: cada lado precisa de exatamente um rei.');
    }
    const turn = parts[1] === 'b' ? 'b' : 'w';
    const c = parts[2] || '-';
    const castling = {
      K: c.includes('K') && board[4] === 'K' && board[7] === 'R',
      Q: c.includes('Q') && board[4] === 'K' && board[0] === 'R',
      k: c.includes('k') && board[60] === 'k' && board[63] === 'r',
      q: c.includes('q') && board[60] === 'k' && board[56] === 'r',
    };
    const ep = parts[3] && /^[a-h][36]$/.test(parts[3]) ? sqFrom(parts[3]) : -1;
    const st = {
      board, turn, castling, ep,
      half: parseInt(parts[4], 10) || 0,
      full: parseInt(parts[5], 10) || 1,
    };
    if (inCheck(st, other(turn))) throw new Error('FEN inválido: o lado que acabou de jogar está em xeque.');
    return st;
  }

  function boardFen(board) {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { out += empty; empty = 0; }
        out += p;
      }
      if (empty) out += empty;
      if (r) out += '/';
    }
    return out;
  }

  function castlingStr(c) {
    return ((c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '')) || '-';
  }

  function toFen(st) {
    return [boardFen(st.board), st.turn, castlingStr(st.castling),
      st.ep >= 0 ? sqName(st.ep) : '-', st.half, st.full].join(' ');
  }

  // Chave da posição para a tripla repetição: en passant só conta se a captura for possível.
  function key(st) {
    let ep = '-';
    if (st.ep >= 0 && legalMoves(st).some((m) => m.flag === 'ep')) ep = sqName(st.ep);
    return [boardFen(st.board), st.turn, castlingStr(st.castling), ep].join(' ');
  }

  function attacked(board, sq, by) {
    const f = sq & 7, r = sq >> 3;
    const w = by === 'w';
    const P = w ? 'P' : 'p', N = w ? 'N' : 'n', K = w ? 'K' : 'k';
    const B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
    const pr = r + (w ? -1 : 1);
    if (pr >= 0 && pr < 8) {
      if (f > 0 && board[pr * 8 + f - 1] === P) return true;
      if (f < 7 && board[pr * 8 + f + 1] === P) return true;
    }
    for (const [df, dr] of KNIGHT) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === N) return true;
    }
    for (const [df, dr] of KING) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === K) return true;
    }
    for (const [dirs, slider] of [[DIAG, B], [ORTH, R]]) {
      for (const [df, dr] of dirs) {
        let nf = f + df, nr = r + dr;
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const p = board[nr * 8 + nf];
          if (p) { if (p === slider || p === Q) return true; break; }
          nf += df; nr += dr;
        }
      }
    }
    return false;
  }

  const kingSq = (board, color) => board.indexOf(color === 'w' ? 'K' : 'k');
  const inCheck = (st, color) => attacked(st.board, kingSq(st.board, color), other(color));

  function pseudoMoves(st) {
    const moves = [];
    const b = st.board, us = st.turn, them = other(us);
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p || colorOf(p) !== us) continue;
      const t = p.toLowerCase(), f = sq & 7, r = sq >> 3;
      const add = (to, extra) => moves.push(Object.assign({ from: sq, to, piece: p, captured: b[to] || null }, extra));

      if (t === 'p') {
        const dir = us === 'w' ? 1 : -1;
        const nr = r + dir;
        if (nr < 0 || nr > 7) continue;
        const promo = nr === (us === 'w' ? 7 : 0);
        const addPawn = (to) => {
          if (promo) for (const pr of ['q', 'r', 'b', 'n']) add(to, { promo: pr });
          else add(to);
        };
        const one = nr * 8 + f;
        if (!b[one]) {
          addPawn(one);
          const two = one + 8 * dir;
          if (r === (us === 'w' ? 1 : 6) && !b[two]) add(two, { flag: 'double' });
        }
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf;
          if (b[to]) { if (colorOf(b[to]) === them) addPawn(to); }
          else if (to === st.ep) add(to, { flag: 'ep', captured: us === 'w' ? 'p' : 'P' });
        }
      } else if (t === 'n' || t === 'k') {
        for (const [df, dr] of t === 'n' ? KNIGHT : KING) {
          const nf = f + df, nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nf;
          if (colorOf(b[to]) !== us) add(to);
        }
      } else {
        const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : DIAG.concat(ORTH);
        for (const [df, dr] of dirs) {
          let nf = f + df, nr = r + dr;
          while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
            const to = nr * 8 + nf;
            if (b[to]) { if (colorOf(b[to]) === them) add(to); break; }
            add(to);
            nf += df; nr += dr;
          }
        }
      }
    }

    // Roque
    const base = us === 'w' ? 0 : 56;
    const king = us === 'w' ? 'K' : 'k', rook = us === 'w' ? 'R' : 'r';
    const short = us === 'w' ? st.castling.K : st.castling.k;
    const long = us === 'w' ? st.castling.Q : st.castling.q;
    if (b[base + 4] === king && (short || long) && !attacked(b, base + 4, them)) {
      if (short && b[base + 7] === rook && !b[base + 5] && !b[base + 6] &&
          !attacked(b, base + 5, them) && !attacked(b, base + 6, them)) {
        moves.push({ from: base + 4, to: base + 6, piece: king, captured: null, flag: 'k' });
      }
      if (long && b[base] === rook && !b[base + 1] && !b[base + 2] && !b[base + 3] &&
          !attacked(b, base + 3, them) && !attacked(b, base + 2, them)) {
        moves.push({ from: base + 4, to: base + 2, piece: king, captured: null, flag: 'q' });
      }
    }
    return moves;
  }

  function makeMove(st, m) {
    const b = st.board.slice();
    const us = st.turn, p = b[m.from];
    b[m.from] = null;
    b[m.to] = m.promo ? (us === 'w' ? m.promo.toUpperCase() : m.promo) : p;
    if (m.flag === 'ep') b[m.to + (us === 'w' ? -8 : 8)] = null;
    if (m.flag === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; }
    if (m.flag === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; }
    const c = Object.assign({}, st.castling);
    if (p === 'K') c.K = c.Q = false;
    if (p === 'k') c.k = c.q = false;
    for (const sq of [m.from, m.to]) {
      if (sq === 7) c.K = false;
      if (sq === 0) c.Q = false;
      if (sq === 63) c.k = false;
      if (sq === 56) c.q = false;
    }
    return {
      board: b,
      turn: other(us),
      castling: c,
      ep: m.flag === 'double' ? (m.from + m.to) / 2 : -1,
      half: p.toLowerCase() === 'p' || m.captured ? 0 : st.half + 1,
      full: st.full + (us === 'b' ? 1 : 0),
    };
  }

  function legalMoves(st) {
    return pseudoMoves(st).filter((m) => {
      const next = makeMove(st, m);
      return !attacked(next.board, kingSq(next.board, st.turn), next.turn);
    });
  }

  function san(st, m, legal) {
    legal = legal || legalMoves(st);
    let s;
    if (m.flag === 'k') s = 'O-O';
    else if (m.flag === 'q') s = 'O-O-O';
    else if (m.piece.toLowerCase() === 'p') {
      s = (m.captured ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
    } else {
      const rivals = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (rivals.length) {
        if (!rivals.some((o) => (o.from & 7) === (m.from & 7))) dis = FILES[m.from & 7];
        else if (!rivals.some((o) => (o.from >> 3) === (m.from >> 3))) dis = String((m.from >> 3) + 1);
        else dis = sqName(m.from);
      }
      s = m.piece.toUpperCase() + dis + (m.captured ? 'x' : '') + sqName(m.to);
    }
    const next = makeMove(st, m);
    if (inCheck(next, next.turn)) s += legalMoves(next).length ? '+' : '#';
    return s;
  }

  const uci = (m) => sqName(m.from) + sqName(m.to) + (m.promo || '');

  // Aceita SAN (Nf3, exd5, O-O, e8=Q) e coordenadas (e2e4, e7e8q).
  function findMove(st, text) {
    const legal = legalMoves(st);
    const raw = String(text).trim();
    if (!raw) return { error: 'Digite um lance.' };

    const coord = raw.toLowerCase().match(/^([a-h][1-8])[-x]?([a-h][1-8])=?([qrbn])?$/);
    if (coord) {
      const from = sqFrom(coord[1]), to = sqFrom(coord[2]);
      const hits = legal.filter((m) => m.from === from && m.to === to);
      if (hits.length) {
        return { move: hits.find((m) => (m.promo || null) === (coord[3] || (hits[0].promo ? 'q' : null))) || hits[0] };
      }
    }

    const clean = raw.replace(/0/g, 'O').replace(/[+#!?x=:\-\s.]/g, '');
    if (/^o{2,3}$/i.test(clean)) {
      const flag = clean.length === 2 ? 'k' : 'q';
      const m = legal.find((o) => o.flag === flag);
      return m ? { move: m } : { error: 'O roque não é possível agora.' };
    }

    const tries = [clean];
    if (/^[kqrnb]/.test(clean)) tries.push(clean[0].toUpperCase() + clean.slice(1));
    let ambiguous = false;
    for (const t of tries) {
      const p = t.match(/^([KQRBN])?([a-h])?([1-8])?([a-h][1-8])([QRBNqrbn])?$/);
      if (!p) continue;
      const type = (p[1] || 'p').toLowerCase();
      const to = sqFrom(p[4]);
      const promo = p[5] ? p[5].toLowerCase() : null;
      const hits = legal.filter((m) =>
        m.piece.toLowerCase() === type && m.to === to &&
        (!p[2] || FILES[m.from & 7] === p[2]) &&
        (!p[3] || (m.from >> 3) + 1 === Number(p[3])) &&
        (m.promo || null) === (m.promo ? (promo || 'q') : promo));
      if (hits.length === 1) return { move: hits[0] };
      if (hits.length > 1) ambiguous = true;
    }
    if (ambiguous) return { error: '"' + raw + '" é ambíguo: mais de uma peça pode fazer esse lance. Indique a origem, como Nbd2 ou b1d2.' };
    return { error: '"' + raw + '" não é um lance legal nesta posição.' };
  }

  function insufficient(board) {
    const pieces = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (p && p.toLowerCase() !== 'k') pieces.push({ t: p.toLowerCase(), dark: ((sq & 7) + (sq >> 3)) % 2 === 0 });
    }
    if (!pieces.length) return true;
    if (pieces.length === 1) return pieces[0].t === 'b' || pieces[0].t === 'n';
    return pieces.every((x) => x.t === 'b' && x.dark === pieces[0].dark);
  }

  // keys: chaves de todas as posições da partida, incluindo a atual.
  function outcome(st, keys) {
    if (!legalMoves(st).length) {
      return inCheck(st, st.turn) ? { type: 'mate', winner: other(st.turn) } : { type: 'stalemate' };
    }
    if (insufficient(st.board)) return { type: 'material' };
    if (st.half >= 100) return { type: 'fifty' };
    if (keys) {
      const k = keys[keys.length - 1];
      if (keys.filter((x) => x === k).length >= 3) return { type: 'repetition' };
    }
    return null;
  }

  function perft(st, depth) {
    if (depth === 0) return 1;
    const moves = legalMoves(st);
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves) n += perft(makeMove(st, m), depth - 1);
    return n;
  }

  // ---- Avaliação aproximada (para a barra de vantagem) ----
  // Material + posição das peças, com uma busca curta para enxergar táticas imediatas.
  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;

  function staticEval(st) {
    let score = 0, material = 0;
    const b = st.board;
    for (let sq = 0; sq < 64; sq++) if (b[sq]) material += VALUE[b[sq].toLowerCase()];
    const endgame = material < 2600;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p) continue;
      const w = p === p.toUpperCase();
      const t = p.toLowerCase();
      const f = sq & 7, r = w ? sq >> 3 : 7 - (sq >> 3);
      const center = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs((sq >> 3) - 3.5)); // 0 na borda, 3 no centro
      let v = VALUE[t];
      if (t === 'p') v += (r - 1) * (endgame ? 12 : 5) + (f >= 2 && f <= 5 ? center * 6 : 0);
      else if (t === 'n') v += center * 12 - 18;
      else if (t === 'b') v += center * 6 - 6;
      else if (t === 'r') v += r === 6 ? 15 : 0;
      else if (t === 'q') v += center * 2;
      else if (t === 'k') v += endgame ? center * 12 : (r === 0 && (f <= 2 || f >= 6) ? 25 : -center * 12);
      score += w ? v : -v;
    }
    return score;
  }

  const order = (moves) => moves.sort((a, c) =>
    (c.captured ? VALUE[c.captured.toLowerCase()] * 10 - VALUE[c.piece.toLowerCase()] : 0) -
    (a.captured ? VALUE[a.captured.toLowerCase()] * 10 - VALUE[a.piece.toLowerCase()] : 0));

  function quiesce(st, alpha, beta, depth) {
    const stand = st.turn === 'w' ? staticEval(st) : -staticEval(st);
    if (depth === 0) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const caps = order(legalMoves(st).filter((m) => m.captured || m.promo));
    for (const m of caps) {
      const v = -quiesce(makeMove(st, m), -beta, -alpha, depth - 1);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function negamax(st, depth, alpha, beta, ply) {
    const moves = legalMoves(st);
    if (!moves.length) return inCheck(st, st.turn) ? -MATE + ply : 0;
    if (st.half >= 100 || insufficient(st.board)) return 0;
    if (depth === 0) return quiesce(st, alpha, beta, 4);
    order(moves);
    let best = -Infinity;
    for (const m of moves) {
      const v = -negamax(makeMove(st, m), depth - 1, -beta, -alpha, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  // Devolve a vantagem do ponto de vista das Brancas: { cp } em centésimos de peão,
  // ou { mate: n } (positivo = Brancas dão mate em n lances, negativo = Pretas).
  function evaluate(st, depth) {
    const v = negamax(st, depth || 2, -Infinity, Infinity, 0);
    const white = st.turn === 'w' ? v : -v;
    if (Math.abs(v) > MATE - 1000) {
      const n = Math.max(1, Math.ceil((MATE - Math.abs(v)) / 2));
      return { mate: white > 0 ? n : -n, cp: white > 0 ? MATE : -MATE };
    }
    return { cp: white, mate: null };
  }

  const api = {
    START, FILES, sqName, sqFrom, colorOf, other, parseFen, toFen, key, attacked, kingSq,
    inCheck, legalMoves, makeMove, san, uci, findMove, outcome, perft, evaluate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Xadrez = api;
})(typeof window !== 'undefined' ? window : globalThis);
