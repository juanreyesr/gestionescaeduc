// src/lib/directorioExcel.js — Exporta el directorio de personas a un .xlsx real
// (Office Open XML) sin dependencias externas: genera las hojas XML y las
// empaqueta en un ZIP sin compresión (método "stored").

import { normalizarSubSede, SUB_SEDES_DEFAULT } from './subSedes.js';

export const SIN_SUB_SEDE = '(Sin sub sede)';

export const COLUMNAS_DIRECTORIO = [
  { titulo: 'Sub Sede', ancho: 32, valor: (p, lista) => normalizarSubSede(p.delegacion, lista) || SIN_SUB_SEDE },
  { titulo: 'Departamento', ancho: 18, valor: p => limpiar(p.departamento) },
  { titulo: 'Nombre', ancho: 38, valor: p => limpiar(p.nombre) },
  { titulo: 'Cargo', ancho: 30, valor: p => limpiar(p.cargo) },
  { titulo: 'Número de teléfono', ancho: 20, valor: p => limpiar(p.telefono) },
  { titulo: 'Correo electrónico', ancho: 36, valor: p => limpiar(p.email) },
];

const limpiar = v => (v == null ? '' : String(v).trim());
const comparar = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });

/** Ordena por sub sede normalizada (las vacías al final) y luego por nombre. */
export function ordenarDirectorio(personas = [], lista = SUB_SEDES_DEFAULT) {
  return [...personas].sort((a, b) => {
    const sa = normalizarSubSede(a.delegacion, lista), sb = normalizarSubSede(b.delegacion, lista);
    if (!sa !== !sb) return sa ? -1 : 1;
    return comparar(sa, sb) || comparar(limpiar(a.nombre), limpiar(b.nombre));
  });
}

/** Filas (incluye encabezado) listas para la hoja. */
export function filasDirectorio(personas = [], lista = SUB_SEDES_DEFAULT) {
  return [
    COLUMNAS_DIRECTORIO.map(c => c.titulo),
    ...ordenarDirectorio(personas, lista).map(p => COLUMNAS_DIRECTORIO.map(c => c.valor(p, lista))),
  ];
}

// ── XML ───────────────────────────────────────────────────────────────────────
export const escaparXml = s => String(s)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const letraColumna = i => String.fromCharCode(65 + i); // hasta 26 columnas

function hojaXml(filas) {
  const ultimaCol = letraColumna(COLUMNAS_DIRECTORIO.length - 1);
  const cols = COLUMNAS_DIRECTORIO
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`).join('');
  const rows = filas.map((fila, r) => {
    const estilo = r === 0 ? ' s="1"' : '';
    const celdas = fila.map((v, c) => {
      const ref = `${letraColumna(c)}${r + 1}`;
      if (v === '') return `<c r="${ref}"${estilo}/>`;
      return `<c r="${ref}" t="inlineStr"${estilo}><is><t xml:space="preserve">${escaparXml(v)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${celdas}</row>`;
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${cols}</cols>`
    + `<sheetData>${rows}</sheetData>`
    + `<autoFilter ref="A1:${ultimaCol}${Math.max(filas.length, 1)}"/>`
    + '</worksheet>';
}

const ARCHIVOS_FIJOS = {
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + '</Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
    + '</Relationships>',
  'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheets><sheet name="Directorio" sheetId="1" r:id="rId1"/></sheets>'
    + '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Directorio!$A$1:$F$1</definedName></definedNames>'
    + '</workbook>',
  'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '</Relationships>',
  'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
    + '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    + '<fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '</styleSheet>',
};

// ── ZIP (stored) ─────────────────────────────────────────────────────────────
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function zipStored(archivos, fecha = new Date()) {
  const enc = new TextEncoder();
  const dosTime = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
  const dosDate = ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
  const locales = [], centrales = [];
  let offset = 0;
  for (const [nombre, contenido] of archivos) {
    const nom = enc.encode(nombre);
    const datos = typeof contenido === 'string' ? enc.encode(contenido) : contenido;
    const crc = crc32(datos);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true);
    loc.setUint16(8, 0, true); loc.setUint16(10, dosTime, true); loc.setUint16(12, dosDate, true);
    loc.setUint32(14, crc, true); loc.setUint32(18, datos.length, true); loc.setUint32(22, datos.length, true);
    loc.setUint16(26, nom.length, true); loc.setUint16(28, 0, true);
    locales.push(new Uint8Array(loc.buffer), nom, datos);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true); cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true); cen.setUint32(16, crc, true); cen.setUint32(20, datos.length, true);
    cen.setUint32(24, datos.length, true); cen.setUint16(28, nom.length, true);
    cen.setUint32(42, offset, true);
    centrales.push(new Uint8Array(cen.buffer), nom);
    offset += 30 + nom.length + datos.length;
  }
  const tamCentral = centrales.reduce((s, b) => s + b.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, offset, true);
  const partes = [...locales, ...centrales, new Uint8Array(fin.buffer)];
  const total = partes.reduce((s, b) => s + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { out.set(p, pos); pos += p.length; }
  return out;
}

/** Devuelve los bytes del .xlsx del directorio ordenado por sub sede y nombre. */
export function directorioXlsxBytes(personas = [], fecha = new Date(), lista = SUB_SEDES_DEFAULT) {
  const archivos = Object.entries(ARCHIVOS_FIJOS);
  archivos.push(['xl/worksheets/sheet1.xml', hojaXml(filasDirectorio(personas, lista))]);
  return zipStored(archivos, fecha);
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Descarga el archivo en el navegador. */
export function descargarDirectorioExcel(personas, lista = SUB_SEDES_DEFAULT, fecha = new Date()) {
  const blob = new Blob([directorioXlsxBytes(personas, fecha, lista)], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const iso = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  a.href = url;
  a.download = `Directorio_CAEDUC_${iso}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
