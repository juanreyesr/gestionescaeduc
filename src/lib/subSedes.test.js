import test from 'node:test';
import assert from 'node:assert/strict';
import {
  limpiarSubSedes, normalizarSubSede, parseSubSedes, personasDeSubSede, SUB_SEDES_DEFAULT,
} from './subSedes.js';

test('une variantes de escritura al nombre oficial', () => {
  assert.equal(normalizarSubSede('Subsede Zacapa'), 'Sub Sede Zacapa');
  assert.equal(normalizarSubSede('Sub sede Quetzaltenango'), 'Sub Sede Quetzaltenango');
  assert.equal(normalizarSubSede('Junta Delegada Coban'), 'Junta Delegada Cobán');
  assert.equal(normalizarSubSede('Psicologia ambiental'), 'Psicología Ambiental');
  assert.equal(normalizarSubSede('Revista colegio de psicólogos'), 'Revista Colegio de Psicólogos');
});

test('usa la lista administrada cuando se pasa', () => {
  const lista = ['Sub Sede Huehuetenango'];
  assert.equal(normalizarSubSede('subsede huehuetenango', lista), 'Sub Sede Huehuetenango');
  assert.equal(normalizarSubSede('Subsede Zacapa', lista), 'Subsede Zacapa');
});

test('conserva valores fuera de la lista y vacíos', () => {
  assert.equal(normalizarSubSede('  Otra sede '), 'Otra sede');
  assert.equal(normalizarSubSede(null), '');
});

test('la lista por defecto no tiene duplicados', () => {
  assert.deepEqual(limpiarSubSedes(SUB_SEDES_DEFAULT), SUB_SEDES_DEFAULT);
});

test('limpiarSubSedes quita vacíos, espacios extra y duplicados', () => {
  assert.deepEqual(limpiarSubSedes([' Sub  Sede A ', '', 'sub sede a', null, 'B']), ['Sub Sede A', 'B']);
});

test('parseSubSedes lee el JSON guardado y usa la lista por defecto si falta o es inválido', () => {
  assert.deepEqual(parseSubSedes('["X","Y"]'), ['X', 'Y']);
  assert.deepEqual(parseSubSedes('[]'), []);
  assert.deepEqual(parseSubSedes(null), SUB_SEDES_DEFAULT);
  assert.deepEqual(parseSubSedes('no es json'), SUB_SEDES_DEFAULT);
  assert.deepEqual(parseSubSedes('{"a":1}'), SUB_SEDES_DEFAULT);
});

test('personasDeSubSede encuentra variantes de escritura', () => {
  const personas = [
    { id: 1, delegacion: 'Sub sede Zacapa' }, { id: 2, delegacion: 'Subsede Zacapa' },
    { id: 3, delegacion: 'CICAPS' }, { id: 4, delegacion: '' },
  ];
  assert.deepEqual(personasDeSubSede(personas, 'Sub Sede Zacapa').map(p => p.id), [1, 2]);
  assert.deepEqual(personasDeSubSede(personas, ''), []);
});
