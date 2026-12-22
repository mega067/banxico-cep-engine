/**
 * @fileoverview Catálogo extensible de códigos de bancos SPEI (Banxico CEP).
 *
 * Para agregar un banco nuevo de forma permanente:
 * 1. Obtén el código de 5 dígitos de Banxico (ej. '40170' para Revolut Bank).
 * 2. Añade la entrada `'CODIGO': 'NOMBRE OFICIAL'` dentro de `EXTRA_BANKS`.
 * 3. Ejecuta `npm test` para verificar que el catálogo carga sin errores.
 */

/**
 * Mapa de instituciones financieras modernas o no incluidas por defecto en cep-banxico.
 * @type {Record<string, string>}
 */
const EXTRA_BANKS = {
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

module.exports = {
  EXTRA_BANKS
};
