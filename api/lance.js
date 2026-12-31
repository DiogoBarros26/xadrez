// POST /api/lance  body: { "lance": "Nf3" }  (SAN ou UCI; pode vir mais de um lance)
// Valida com o motor de regras e grava na partida compartilhada.
const { carregar, salvar, aplicarTexto } = require('../lib/partida.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Use POST.' });
  let corpo = req.body;
  if (typeof corpo === 'string') {
    try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; }
  }
  try {
    const d = await carregar();
    const erro = aplicarTexto(d, corpo && corpo.lance);
    if (erro) return res.status(400).json({ ok: false, error: erro });
    d.atualizado = new Date().toISOString();
    await salvar(d);
    res.status(200).json({ ok: true, estado: d });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
