const fs = require('fs');
const path = require('path');
const { Transferencia, configure } = require('cep-banxico');

// Entorno de producción Banxico (false = producción)
configure(false);

let cepBanksMod = null;
try {
  cepBanksMod = require('cep-banxico/src/banks');
  if (cepBanksMod && cepBanksMod.BANKS) {
    const extraBanks = {
      '40638': 'NU MEXICO',
      '90646': 'STP',
      '40170': 'REVOLUT BANK',
      '90728': 'SPIN BY OXXO',
      '90722': 'MERCADO PAGO W',
      '90714': 'KLAR',
      '90730': 'STORI',
      '40148': 'UALA',
      '90721': 'ALBO',
      '90723': 'CUENCA',
      '90710': 'NVIO',
      '90660': 'ALTOR',
      '90706': 'ARCUS FI',
      '90659': 'ASP INTEGRA OPC',
      '37166': 'BABIEN',
      '40133': 'ACTINVER'
    };
    Object.entries(extraBanks).forEach(([code, name]) => {
      if (!cepBanksMod.BANKS[code]) cepBanksMod.BANKS[code] = name;
    });
  }
} catch (e) {
  console.error('[banxico-cep-engine] No se pudo inicializar catálogo cep-banxico:', e.message);
}

/**
 * Registra dinámicamente un código de banco si no existe en cep-banxico.
 */
function ensureBankRegistered(code, label) {
  if (!code || !cepBanksMod || !cepBanksMod.BANKS) return;
  const c = String(code).trim();
  if (c && !cepBanksMod.BANKS[c]) {
    cepBanksMod.BANKS[c] = label ? String(label).trim() : `BANCO_${c}`;
  }
}

/**
 * Devuelve la lista ordenada de bancos SPEI soportados.
 */
function getBanksList() {
  const map = (cepBanksMod && cepBanksMod.BANKS) ? cepBanksMod.BANKS : {};
  return Object.entries(map)
    .map(([code, name]) => ({ code: String(code), name: String(name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Normaliza la clave de rastreo y genera variantes (ej. prefijo CPO para Mercado Pago 90722).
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
 * Formatea fecha en DD-MM-YYYY usando zona horaria America/Mexico_City.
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
 * Consulta puntual a Banxico CEP para una fecha DD-MM-YYYY.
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
 * Validación inteligente: prueba hoy y ayer en hora de México, más variantes CPO.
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
  createJsonDuplicateGuard
};
