// POST /api/desistir  body: { "lado": "w" | "b" }  (o lado que desiste)
// Grava o resultado na partida compartilhada; depois disso nenhum lance é aceito.
const X = require('../engine.js');
const { carregar, salvar, reconstruir } = require('../lib/partida.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Use POST.' });
  let corpo = req.body;
  if (typeof corpo === 'string') {
    try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; }
  }
  const lado = corpo && corpo.lado;
  if (lado !== 'w' && lado !== 'b') return res.status(400).json({ ok: false, error: 'Lado inválido.' });
  try {
    const d = await carregar();
    if (d.resultado) return res.status(400).json({ ok: false, error: 'A partida já terminou.' });
    const { st, hist } = reconstruir(d);
    if (X.outcome(st, hist.map(X.key))) return res.status(400).json({ ok: false, error: 'A partida já terminou.' });
    d.resultado = { tipo: 'desistencia', vencedor: lado === 'w' ? 'b' : 'w' };
    d.atualizado = new Date().toISOString();
    await salvar(d);
    res.status(200).json({ ok: true, estado: d });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
