// POST /api/novo  body opcional: { "white": "...", "black": "..." }
// Zera a partida compartilhada no banco (posição inicial, sem lances, sem resultado).
const X = require('../engine.js');
const { carregar, salvar } = require('../lib/partida.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Use POST.' });
  let corpo = req.body;
  if (typeof corpo === 'string') {
    try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; }
  }
  corpo = corpo || {};
  try {
    const antigo = await carregar();
    const nome = (v, p) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : p);
    const d = {
      startFen: X.START,
      ucis: [],
      white: nome(corpo.white, antigo.white || 'Brancas'),
      black: nome(corpo.black, antigo.black || 'Pretas'),
      atualizado: new Date().toISOString(),
    };
    await salvar(d);
    res.status(200).json({ ok: true, estado: d });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
