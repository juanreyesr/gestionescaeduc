// src/lib/subSedes.js — Lista fija de Delegaciones / Sub Sedes del directorio.
// Basada en los valores registrados en directorio_personas (dic 2026).
// Para agregar una nueva, añádela aquí: aparecerá en el formulario y en el Excel.

export const SUB_SEDES = [
  'Sub Sede Cobán',
  'Sub Sede Quetzaltenango',
  'Sub Sede Zacapa',
  'Junta Delegada Cobán',
  'Junta Delegada Quetzaltenango',
  'Asociación Jalapa',
  'CICAPS',
  'Defensa Gremial',
  'Psicología Ambiental',
  'Revista Colegio de Psicólogos',
];

const clave = s => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

const POR_CLAVE = new Map(SUB_SEDES.map(s => [clave(s), s]));

/**
 * Devuelve el nombre oficial de la sub sede si coincide con la lista
 * (ignorando mayúsculas, tildes y espacios: "Subsede Zacapa" → "Sub Sede Zacapa").
 * Si no coincide, devuelve el texto original recortado.
 */
export function normalizarSubSede(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return '';
  return POR_CLAVE.get(clave(texto)) || texto;
}
