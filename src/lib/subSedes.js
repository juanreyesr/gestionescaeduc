// src/lib/subSedes.js — Lista de Delegaciones / Sub Sedes del directorio.
// La lista se administra desde la aplicación (Directorio → "Sub sedes") y se
// guarda como JSON en app_settings.directorio_sub_sedes. Si aún no existe,
// se usa SUB_SEDES_DEFAULT (valores registrados en directorio_personas, dic 2026).

export const SUB_SEDES_SETTING_KEY = 'directorio_sub_sedes';

export const SUB_SEDES_DEFAULT = [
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

/** Clave de comparación: ignora mayúsculas, tildes, espacios y signos. */
export const claveSubSede = s => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

/** Limpia una lista: recorta, quita vacíos y duplicados (por clave). */
export function limpiarSubSedes(lista) {
  const vistas = new Set();
  const out = [];
  for (const item of Array.isArray(lista) ? lista : []) {
    const nombre = String(item ?? '').trim().replace(/\s+/g, ' ');
    const k = claveSubSede(nombre);
    if (!k || vistas.has(k)) continue;
    vistas.add(k);
    out.push(nombre);
  }
  return out;
}

/** Lee el valor guardado en app_settings; si no hay o es inválido, usa la lista por defecto. */
export function parseSubSedes(valor) {
  if (valor == null || valor === '') return [...SUB_SEDES_DEFAULT];
  try {
    const datos = typeof valor === 'string' ? JSON.parse(valor) : valor;
    return Array.isArray(datos) ? limpiarSubSedes(datos) : [...SUB_SEDES_DEFAULT];
  } catch {
    return [...SUB_SEDES_DEFAULT];
  }
}

/**
 * Devuelve el nombre oficial de la sub sede si coincide con la lista
 * (ignorando mayúsculas, tildes y espacios: "Subsede Zacapa" → "Sub Sede Zacapa").
 * Si no coincide, devuelve el texto original recortado.
 */
export function normalizarSubSede(valor, lista = SUB_SEDES_DEFAULT) {
  const texto = String(valor ?? '').trim();
  if (!texto) return '';
  const k = claveSubSede(texto);
  return lista.find(s => claveSubSede(s) === k) || texto;
}

/** Personas cuya sub sede (normalizada) es `nombre`. */
export function personasDeSubSede(personas, nombre) {
  const k = claveSubSede(nombre);
  return (personas || []).filter(p => k && claveSubSede(p.delegacion) === k);
}
