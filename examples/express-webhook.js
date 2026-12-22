const path = require('path');
const { validarPagoInteligente, getBanksList, createJsonDuplicateGuard } = require('../src');

const dupGuard = createJsonDuplicateGuard(path.join(__dirname, 'processed_rastreos.json'));

/**
 * Ejemplo de handler Express para verificar un depósito SPEI contra tu CLABE.
 */
async function verifySpeiHandler(req, res) {
  const { claveRastreo, bancoEmisor, monto } = req.body;
  const MI_BANCO_RECEPTOR = '40638'; // NU MEXICO
  const MI_CLABE = '638180000147867948';

  const cleanKey = String(claveRastreo || '').trim().toUpperCase();
  if (dupGuard.has(cleanKey)) {
    return res.status(400).json({ error: 'Esta clave de rastreo ya fue utilizada.' });
  }

  const result = await validarPagoInteligente(cleanKey, bancoEmisor, MI_BANCO_RECEPTOR, MI_CLABE, monto);
  if (!result.valido) {
    return res.status(400).json({ error: 'No se encontró la transferencia en Banxico CEP.' });
  }

  dupGuard.markUsed(result.claveRastreoNormalizada || cleanKey);
  return res.json({ success: true, data: result });
}

console.log('Bancos disponibles:', getBanksList().length);
module.exports = { verifySpeiHandler };
