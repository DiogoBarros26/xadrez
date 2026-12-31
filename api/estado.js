// GET /api/estado: devolve a partida compartilhada atual.
const { carregar } = require('../lib/partida.js');

module.exports = async (req, res) => {
  try {
    const d = await carregar();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(d);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
