/**
 * @fileoverview Motor independiente de comprobación SPEI directo contra Banxico CEP.
 * @module banxico-cep-engine
 */

const fs = require('fs');
const path = require('path');
const { Transferencia, configure } = require('cep-banxico');
const { EXTRA_BANKS } = require('./banksCatalog');

// Entorno de producción Banxico (false = producción, true = pruebas)
configure(false);

let cepBanksMod = null;
try {
  cepBanksMod = require('cep-banxico/src/banks');
  if (cepBanksMod && cepBanksMod.BANKS) {
    Object.entries(EXTRA_BANKS).forEach(([code, name]) => {
      if (!cepBanksMod.BANKS[code]) cepBanksMod.BANKS[code] = name;
    });
  }
} catch (e) {
  console.error('[banxico-cep-engine] No se pudo inicializar catálogo cep-banxico:', e.message);
}

/**
 * Registra dinámicamente un código de banco en tiempo de ejecución si no existe en cep-banxico.
 * Útil cuando Banxico habilita una nueva institución financiera sin esperar actualización del paquete base.
 *
 * @param {string} code - Código Banxico de 5 dígitos (ej. '40170').
 * @param {string} [label] - Nombre legible del banco (ej. 'REVOLUT BANK').
 */
function ensureBankRegistered(code, label) {
  if (!code || !cepBanksMod || !cepBanksMod.BANKS) return;
  const c = String(code).trim();
  if (c && !cepBanksMod.BANKS[c]) {
    cepBanksMod.BANKS[c] = label ? String(label).trim() : `BANCO_${c}`;
  }
}

/**
 * Devuelve la lista ordenada alfabéticamente de todos los bancos SPEI soportados.
 *
 * @returns {Array<{code: string, name: string}>} Lista de bancos con código y nombre.
 */
function getBanksList() {
  const map = (cepBanksMod && cepBanksMod.BANKS) ? cepBanksMod.BANKS : {};
  return Object.entries(map)
    .map(([code, name]) => ({ code: String(code), name: String(name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Normaliza la clave de rastreo y genera variantes compatibles (ej. prefijo CPO para Mercado Pago 90722).
 *
 * @param {string} claveRastreo - Clave de rastreo ingresada por el usuario.
 * @param {string} emisorBankCode - Código Banxico del banco emisor.
 * @returns {string[]} Lista ordenada de claves candidatas a consultar.
 */
function buildTrackingCandidates(claveRastreo, emisorBankCode) {
  let cleanStr = String(claveRastreo || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/#+/g, '')
    .toUpperCase();
  cleanStr = cleanStr.replace(/^(CPO[-_:\s]*)+/i, 'CPO');

  const candidates = [cleanStr];
  if (String(emisorBankCode) === '90722' || !/^[A-Za-z]/.test(cleanStr)) {
    if (!cleanStr.startsWith('CPO') && /^\d+$/.test(cleanStr)) {
      candidates.unshift(`CPO${cleanStr}`);
    } else if (cleanStr.startsWith('CPO')) {
      const bareDigits = cleanStr.replace(/^CPO/i, '');
      if (bareDigits && !candidates.includes(bareDigits)) {
        candidates.push(bareDigits);
      }
    }
  }
  return candidates.filter(Boolean);
}

/**
 * Formatea una fecha en formato DD-MM-YYYY usando zona horaria America/Mexico_City.
 *
 * @param {number} [daysOffset=0] - Desplazamiento en días (0 = hoy, -1 = ayer).
 * @returns {string} Fecha en formato DD-MM-YYYY.
 */
function getMexicoDateStr(daysOffset = 0) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  const parts = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).formatToParts(d);
  const map = {};
  parts.forEach(p => { map[p.type] = p.value; });
  return `${map.day}-${map.month}-${map.year}`;
}

/**
 * Realiza una consulta puntual al CEP de Banxico para una fecha específica.
 * Incluye hasta 2 reintentos automáticos ante errores transitorios de red o HTTP 500.
 *
 * @param {string} dateStr - Fecha de operación en formato 'DD-MM-YYYY'.
 * @param {string} claveRastreo - Clave de rastreo SPEI normalizada.
 * @param {string} emisorBankCode - Código Banxico del banco emisor (5 dígitos).
 * @param {string} receptorBankCode - Código Banxico del banco receptor (5 dígitos).
 * @param {string} receptorAccount - CLABE destino de 18 dígitos.
 * @param {number} montoPesos - Monto exacto en MXN (ej. 150.50).
 * @returns {Promise<object|null>} Objeto con datos validados o null si no se encontró.
 */
async function validarPagoBanxico(dateStr, claveRastreo, emisorBankCode, receptorBankCode, receptorAccount, montoPesos) {
  ensureBankRegistered(emisorBankCode);
  ensureBankRegistered(receptorBankCode);

  for (let intento = 1; intento <= 2; intento++) {
    try {
      const montoCentavos = Math.round(Number(montoPesos) * 100);
      const transferencia = await Transferencia.validar(
        dateStr,
        claveRastreo,
        String(emisorBankCode),
        String(receptorBankCode),
        String(receptorAccount).replace(/\s+/g, ''),
        montoCentavos
      );

      if (transferencia) {
        return {
          valido: true,
          cepPending: false,
          nombreEmisor: transferencia.ordenante ? transferencia.ordenante.nombre : '',
          rfcEmisor: transferencia.ordenante ? transferencia.ordenante.rfc : '',
          montoValidado: transferencia.montoPesos || Number(montoPesos),
          fecha: transferencia.fechaOperacion || dateStr,
          concepto: transferencia.conceptoPago || ''
        };
      }
      return null;
    } catch (error) {
      const msg = error.message || '';
      if (error.name === 'CepNotAvailableError' || /transferencia fue encontrada/i.test(msg)) {
        return {
          valido: true,
          cepPending: true,
          nombreEmisor: '',
          rfcEmisor: '',
          montoValidado: Number(montoPesos),
          fecha: dateStr,
          concepto: 'Transferencia confirmada en Banxico (CEP en generación)'
        };
      }
      if ((msg.includes('500') || msg.includes('timeout') || msg.includes('network') || msg.includes('fetch')) && intento === 1) {
        await new Promise(r => setTimeout(r, 800));
        continue;
      }
      return null;
    }
  }
  return null;
}

/**
 * Validación inteligente recomendada:
 * - Normaliza clave de rastreo y variantes (ej. CPO de Mercado Pago).
 * - Consulta automáticamente la fecha de hoy y ayer en horario de México.
 *
 * @param {string} claveRastreo - Clave de rastreo SPEI.
 * @param {string} emisorBankCode - Código Banxico del banco emisor.
 * @param {string} receptorBankCode - Código Banxico del banco receptor.
 * @param {string} receptorAccount - CLABE destino de 18 dígitos.
 * @param {number} montoPesos - Monto exacto en MXN.
 * @returns {Promise<object>} Resultado con `{ valido: boolean, ... }`.
 */
async function validarPagoInteligente(claveRastreo, emisorBankCode, receptorBankCode, receptorAccount, montoPesos) {
  const fechas = [getMexicoDateStr(0), getMexicoDateStr(-1)];
  const claves = buildTrackingCandidates(claveRastreo, emisorBankCode);

  for (const clave of claves) {
    for (const fecha of fechas) {
      const res = await validarPagoBanxico(fecha, clave, emisorBankCode, receptorBankCode, receptorAccount, montoPesos);
      if (res && res.valido) {
        return { ...res, claveRastreoNormalizada: clave };
      }
    }
  }
  return { valido: false };
}

/**
 * Guardia simple anti-duplicados respaldado en archivo JSON para proyectos ligeros.
 * Para alta concurrencia, se recomienda usar adicionalmente una tabla SQLite con PRIMARY KEY en trackingNumber.
 *
 * @param {string} filePath - Ruta al archivo JSON de claves procesadas.
 * @returns {{ has: (trackingKey: string) => boolean, markUsed: (trackingKey: string) => void }}
 */
function createJsonDuplicateGuard(filePath) {
  const resolved = path.resolve(filePath);
  const readSet = () => {
    try {
      if (fs.existsSync(resolved)) {
        return new Set(JSON.parse(fs.readFileSync(resolved, 'utf8')) || []);
      }
    } catch (_) {}
    return new Set();
  };
  return {
    has(trackingKey) {
      return readSet().has(String(trackingKey).trim().toUpperCase());
    },
    markUsed(trackingKey) {
      const set = readSet();
      set.add(String(trackingKey).trim().toUpperCase());
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      fs.writeFileSync(resolved, JSON.stringify(Array.from(set), null, 2), 'utf8');
    }
  };
}

module.exports = {
  validarPagoBanxico,
  validarPagoInteligente,
  buildTrackingCandidates,
  getMexicoDateStr,
  ensureBankRegistered,
  getBanksList,
  createJsonDuplicateGuard,
  EXTRA_BANKS
};
