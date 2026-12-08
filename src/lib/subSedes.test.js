import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarSubSede, SUB_SEDES } from './subSedes.js';

test('une variantes de escritura al nombre oficial', () => {
  assert.equal(normalizarSubSede('Subsede Zacapa'), 'Sub Sede Zacapa');
  assert.equal(normalizarSubSede('Sub sede Quetzaltenango'), 'Sub Sede Quetzaltenango');
  assert.equal(normalizarSubSede('Junta Delegada Coban'), 'Junta Delegada Cobán');
  assert.equal(normalizarSubSede('Psicologia ambiental'), 'Psicología Ambiental');
  assert.equal(normalizarSubSede('Revista colegio de psicólogos'), 'Revista Colegio de Psicólogos');
});

test('conserva valores fuera de la lista y vacíos', () => {
  assert.equal(normalizarSubSede('  Otra sede '), 'Otra sede');
  assert.equal(normalizarSubSede(null), '');
});

test('la lista no tiene duplicados', () => {
  assert.equal(new Set(SUB_SEDES).size, SUB_SEDES.length);
});
