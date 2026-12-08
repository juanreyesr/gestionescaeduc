import test from 'node:test';
import assert from 'node:assert/strict';
import {
  crc32, directorioXlsxBytes, escaparXml, filasDirectorio, ordenarDirectorio, SIN_SUB_SEDE,
} from './directorioExcel.js';

const personas = [
  { nombre: 'Zoila Pérez', cargo: 'Coordinadora', delegacion: 'Sub Sede Cobán', telefono: '5555-1111', email: 'z@x.com' },
  { nombre: 'Ana López', cargo: 'Delegada', delegacion: '', telefono: '', email: 'a@x.com' },
  { nombre: 'Ángel Ruiz', cargo: 'Delegado', delegacion: 'Sub Sede Cobán', telefono: '5555-2222', email: null },
  { nombre: 'Beto Gil', cargo: 'Enlace', delegacion: 'Asociación Jalapa', departamento: 'Jalapa', telefono: '5555-3333', email: 'b@x.com' },
  { nombre: 'Carla Paz', cargo: 'Vocal', delegacion: 'subsede coban', departamento: 'Alta Verapaz', telefono: '', email: '' },
];

test('ordena por sub sede, luego nombre, y deja sin sub sede al final', () => {
  assert.deepEqual(ordenarDirectorio(personas).map(p => p.nombre),
    ['Beto Gil', 'Ángel Ruiz', 'Carla Paz', 'Zoila Pérez', 'Ana López']);
});

test('filas con encabezado y columnas en el orden pedido', () => {
  const filas = filasDirectorio(personas);
  assert.deepEqual(filas[0], ['Sub Sede', 'Departamento', 'Nombre', 'Cargo', 'Número de teléfono', 'Correo electrónico']);
  assert.deepEqual(filas[2], ['Sub Sede Cobán', '', 'Ángel Ruiz', 'Delegado', '5555-2222', '']);
  assert.deepEqual(filas[3].slice(0, 3), ['Sub Sede Cobán', 'Alta Verapaz', 'Carla Paz']);
  assert.equal(filas[5][0], SIN_SUB_SEDE);
});

test('escapa caracteres XML', () => {
  assert.equal(escaparXml('A & <B> "c"'), 'A &amp; &lt;B&gt; &quot;c&quot;');
});

test('crc32 conocido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});

test('genera un zip válido con las partes del xlsx', () => {
  const bytes = directorioXlsxBytes(personas, new Date(2026, 11, 8));
  assert.equal(new DataView(bytes.buffer).getUint32(0, true), 0x04034b50);
  const texto = new TextDecoder().decode(bytes);
  for (const parte of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml']) {
    assert.ok(texto.includes(parte), parte);
  }
  assert.ok(texto.includes('Sub Sede Cobán'));
});

test('agrupa según la lista administrada', () => {
  const filas = filasDirectorio([{ nombre: 'X', delegacion: 'sub sede peten' }], ['Sub Sede Petén']);
  assert.equal(filas[1][0], 'Sub Sede Petén');
});
