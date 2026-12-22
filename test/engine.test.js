const assert = require('assert');
const fs = require('fs');
const path = require('path');
const engine = require('../src');

// 1. Verificar bancos modernos registrados (Nu, Revolut, STP, Mercado Pago)
const banks = engine.getBanksList();
const codes = new Set(banks.map(b => b.code));
assert(codes.has('40638'), 'Debe incluir NU MEXICO (40638)');
assert(codes.has('40170'), 'Debe incluir REVOLUT BANK (40170)');
assert(codes.has('90646'), 'Debe incluir STP (90646)');
assert(codes.has('90722'), 'Debe incluir MERCADO PAGO W (90722)');

// 2. Verificar variantes de clave Mercado Pago (CPO)
const mpVars = engine.buildTrackingCandidates('196546086002', '90722');
assert.strictEqual(mpVars[0], 'CPO196546086002');
assert(mpVars.includes('196546086002'));

const dupClean = engine.buildTrackingCandidates('cpo-cpo12345', '90722');
assert.strictEqual(dupClean[0], 'CPO12345');

// 3. Verificar guardia anti-duplicados JSON
const tmpFile = path.join(__dirname, 'tmp_dup_test.json');
const guard = engine.createJsonDuplicateGuard(tmpFile);
assert.strictEqual(guard.has('NU123'), false);
guard.markUsed('nu123');
assert.strictEqual(guard.has('NU123'), true);
fs.unlinkSync(tmpFile);

console.log('ALL_BANXICO_ENGINE_TESTS_PASSED (banks:', banks.length, ')');
