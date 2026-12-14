// src/InformeLaboresView.jsx — Informe de labores para Junta Directiva
//
// Se eligen las fechas, el sistema trae las actividades del calendario del
// Aula Virtual y las solicitudes de publicación que aún no están en él, y la
// persona revisa cada una: participantes (presencial y virtual en un solo
// número), tipo de actividad (taller, conferencia...), modalidad, o si se
// excluye. Esas correcciones se guardan. También se resumen los avales
// solicitados y aprobados del período. Al final se genera el informe paginado
// con el membrete y la firma del Coordinador.

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Award, BarChart3, CalendarRange, CheckCircle2, Download, Eye, Loader, RefreshCw,
} from 'lucide-react';
import { supabase } from './supabaseClient.js';
import {
  ALTO_CONTENIDO,
  ANCHO_CONTENIDO,
  compararConAnterior,
  componerPaginas,
  construirBloques,
  etiquetaPeriodo,
  fechaLarga,
  MODALIDADES,
  nombreArchivoLabores,
  nombreMes,
  paginarBloques,
  referenciaAnterior,
  resumirAvales,
  resumirPorMes,
  reunirActividades,
  SIN_TIPO,
  textoVariacion,
  TIPOS,
  ventanaComparable,
} from './lib/informeLabores.js';

const TABLA_AJUSTES = 'caeduc_informe_labores_ajustes';
const SQL = 'supabase/2026_informe_labores.sql';
const SQL_TIPO = 'supabase/2026_informe_labores_tipo.sql';
const SQL_ALCANCE = 'supabase/2026_informe_labores_alcance.sql';
// Clave reservada en la tabla de ajustes para la cifra de alcance escrita a mano.
const CLAVE_ALCANCE = '__alcance_aula_virtual';
// Cifra del contador del aula a diciembre de 2026, mientras no se lea en vivo.
const ALCANCE_INICIAL = 10250;

const hoyISO = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

const inputClass = 'mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200';

const faltaSQL = (mensaje = '') => /does not exist|schema cache|Could not find|function/i.test(mensaje);

// Mide cada bloque con el mismo ancho y tipografía del área útil de la página
// y lo reparte en páginas carta.
const paginarEnNavegador = (bloques) => {
  const medidor = document.createElement('div');
  medidor.style.cssText = `position:fixed;left:-10000px;top:0;width:${ANCHO_CONTENIDO}px;font-family:'Segoe UI',Arial,sans-serif;visibility:hidden;`;
  document.body.appendChild(medidor);
  const medir = (html) => {
    const caja = document.createElement('div');
    caja.style.display = 'flow-root';
    caja.innerHTML = html;
    medidor.appendChild(caja);
    const alto = caja.getBoundingClientRect().height;
    medidor.removeChild(caja);
    return Math.ceil(alto);
  };
  try {
    const alturas = bloques.map(item => medir(item.html));
    const cache = {};
    return paginarBloques(bloques, alturas, ALTO_CONTENIDO, html => (cache[html] ??= medir(html)));
  } finally {
    document.body.removeChild(medidor);
  }
};

const Tarjeta = ({ valor, etiqueta, tono }) => (
  <div className={`rounded-2xl border bg-white p-4 shadow-sm ${tono}`}>
    <p className="text-2xl font-black tabular-nums">{new Intl.NumberFormat('es-GT').format(valor)}</p>
    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-slate-500">{etiqueta}</p>
  </div>
);

const fechaCorta = (fecha = '') => {
  const [anio, mes, dia] = String(fecha || '').split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : '—';
};

export default function InformeLaboresView({ publicaciones = [], avales = [], membreteUrl, firmante, onPreview, onDownload }) {
  const anio = hoyISO().slice(0, 4);
  const [desde, setDesde] = useState(`${anio}-01-01`);
  // Por defecto, el año completo: así el informe de cierre cubre hasta el 31 de
  // diciembre y los avales se comparan con el mismo período del año anterior.
  const [hasta, setHasta] = useState(`${anio}-12-31`);
  const [fechaInforme, setFechaInforme] = useState(hoyISO());
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [datosAula, setDatosAula] = useState(null);
  // Certificados del aula en las mismas fechas del año anterior (comparativa).
  const [certificadosAnterior, setCertificadosAnterior] = useState(null);
  const [ajustes, setAjustes] = useState({});
  const [generando, setGenerando] = useState('');
  // Accesos acumulados a las capacitaciones del Aula Virtual (contador de reproducciones).
  const [alcance, setAlcance] = useState(String(ALCANCE_INICIAL));
  const [alcanceEnVivo, setAlcanceEnVivo] = useState(false);

  const cargar = async () => {
    if (!desde || !hasta || desde > hasta) {
      setAviso({ tipo: 'error', texto: 'Revisa las fechas: la fecha inicial debe ser anterior a la final.' });
      return;
    }
    setCargando(true);
    setAviso(null);
    const ventana = ventanaComparable({ desde, hasta, referencia: referenciaAnterior(hasta) });
    const [{ data, error }, ajustesResp, anteriorResp] = await Promise.all([
      supabase.rpc('caeduc_informe_labores_datos', { p_desde: desde, p_hasta: hasta }),
      supabase.from(TABLA_AJUSTES).select('*'),
      ventana
        ? supabase.rpc('caeduc_informe_labores_datos', { p_desde: ventana.anterior.desde, p_hasta: ventana.anterior.hasta })
        : Promise.resolve({ data: null, error: null }),
    ]);
    setCertificadosAnterior(ventana && !anteriorResp.error ? (anteriorResp.data?.certificados || []) : null);
    setCargando(false);
    if (error) {
      setDatosAula({ actividades: [], certificados: [] });
      setAviso({
        tipo: 'error',
        texto: faltaSQL(error.message)
          ? `No se pudieron leer los datos del Aula Virtual: falta ejecutar ${SQL} en el SQL Editor de Supabase. Por ahora solo se muestran las solicitudes de publicación.`
          : `No se pudieron leer los datos del Aula Virtual: ${error.message}. Por ahora solo se muestran las solicitudes de publicación.`,
      });
    } else {
      setDatosAula({ actividades: data?.actividades || [], certificados: data?.certificados || [] });
    }
    const guardado = !ajustesResp.error ? (ajustesResp.data || []).find(fila => fila.clave === CLAVE_ALCANCE) : null;
    const enVivo = !error && data?.reproducciones_total !== undefined && data?.reproducciones_total !== null;
    setAlcanceEnVivo(enVivo);
    if (enVivo) setAlcance(String(data.reproducciones_total));
    else if (guardado?.asistentes) setAlcance(String(guardado.asistentes));
    if (!ajustesResp.error) {
      setAjustes(Object.fromEntries((ajustesResp.data || []).map(fila => [fila.clave, fila])));
    }
  };

  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const actividades = useMemo(() => (datosAula
    ? reunirActividades({ aula: datosAula.actividades, publicaciones, desde, hasta, ajustes })
    : []), [datosAula, publicaciones, desde, hasta, ajustes]);

  const resumen = useMemo(
    () => resumirPorMes({ actividades, certificados: datosAula?.certificados || [], desde, hasta }),
    [actividades, datosAula, desde, hasta],
  );

  const resumenAvales = useMemo(() => resumirAvales({ avales, desde, hasta }), [avales, desde, hasta]);

  const comparativa = useMemo(() => (datosAula ? compararConAnterior({
    actividades,
    certificados: datosAula.certificados,
    certificadosAnterior,
    avales,
    desde,
    hasta,
  }) : null), [datosAula, actividades, certificadosAnterior, avales, desde, hasta]);

  const guardarAjuste = async (clave, cambios) => {
    const siguiente = { ...(ajustes[clave] || { clave, incluir: true }), ...cambios, clave };
    setAjustes(actual => ({ ...actual, [clave]: siguiente }));
    const fila = {
      clave,
      asistentes: siguiente.asistentes === '' || siguiente.asistentes === undefined ? null : siguiente.asistentes,
      modalidad: siguiente.modalidad || null,
      incluir: siguiente.incluir !== false,
      updated_at: new Date().toISOString(),
    };
    // La columna `tipo` se agregó después: solo se envía cuando se usa, para que
    // los demás ajustes se sigan guardando aunque falte ejecutar su SQL.
    if (Object.prototype.hasOwnProperty.call(siguiente, 'tipo')) fila.tipo = siguiente.tipo || null;
    const { error } = await supabase.from(TABLA_AJUSTES).upsert(fila);
    if (error) {
      setAviso({
        tipo: 'error',
        texto: faltaSQL(error.message)
          ? `El cambio se usará en este informe, pero no se guardó: falta ejecutar ${/tipo/i.test(error.message) ? SQL_TIPO : SQL} en Supabase.`
          : `El cambio se usará en este informe, pero no se guardó: ${error.message}`,
      });
    }
  };

  const generar = async (modo) => {
    setGenerando(modo);
    try {
      const alcanceAula = Number(alcance) > 0 ? { total: Number(alcance), fecha: fechaInforme } : null;
      const bloques = construirBloques({ resumen, avales: resumenAvales, comparativa, alcanceAula, desde, hasta, fechaInforme, firmante });
      const paginas = paginarEnNavegador(bloques);
      const html = componerPaginas(paginas, { membreteUrl, titulo: `Informe de labores CAEDUC ${etiquetaPeriodo(desde, hasta)}` });
      if (modo === 'vista') onPreview(html);
      else await onDownload(html, nombreArchivoLabores(desde, hasta));
    } finally {
      setGenerando('');
    }
  };

  const incluidas = actividades.filter(item => item.incluir);
  const sinDato = incluidas.filter(item => item.asistentes === null).length;
  const sinTipo = incluidas.filter(item => !item.origenTipo).length;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-caeduc-pink">Cierre del período</p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-slate-800"><CalendarRange className="text-caeduc-blue" size={25}/> Informe de labores a Junta Directiva</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">Elige el período. Se toman las actividades del calendario del Aula Virtual y las solicitudes de publicación que todavía no están en el calendario. Revisa los participantes y el tipo de cada una (taller, conferencia...); lo que corrijas aquí se guarda para la próxima vez. El informe también incluye los avales solicitados y aprobados en el período.</p>
      </header>

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="labores-desde" className="block text-sm font-extrabold text-slate-700">Desde</label>
          <input id="labores-desde" type="date" value={desde} onChange={e => setDesde(e.target.value)} className={inputClass}/>
        </div>
        <div>
          <label htmlFor="labores-hasta" className="block text-sm font-extrabold text-slate-700">Hasta</label>
          <input id="labores-hasta" type="date" value={hasta} onChange={e => setHasta(e.target.value)} className={inputClass}/>
        </div>
        <div>
          <label htmlFor="labores-fecha" className="block text-sm font-extrabold text-slate-700">Fecha del informe</label>
          <input id="labores-fecha" type="date" value={fechaInforme} onChange={e => setFechaInforme(e.target.value)} className={inputClass}/>
        </div>
        <div className="flex items-end">
          <button type="button" onClick={cargar} disabled={cargando} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-caeduc-blue px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-caeduc-blueDark disabled:opacity-60">
            {cargando ? <Loader size={17} className="animate-spin"/> : <RefreshCw size={17}/>} {cargando ? 'Cargando...' : 'Actualizar datos'}
          </button>
        </div>
      </section>

      {aviso && (
        <p role="status" className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${aviso.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          <AlertCircle size={17} className="mt-0.5 shrink-0"/> {aviso.texto}
        </p>
      )}

      {datosAula && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tarjeta valor={resumen.totales.actividades} etiqueta="Actividades" tono="border-slate-200 text-caeduc-blueDark"/>
            <Tarjeta valor={resumen.totales.enVivo} etiqueta="Participantes en vivo" tono="border-pink-200 text-caeduc-pink"/>
            <Tarjeta valor={resumen.totales.aula} etiqueta="Certificados Aula Virtual" tono="border-teal-200 text-teal-700"/>
            <Tarjeta valor={resumen.totales.total} etiqueta="Beneficiados" tono="border-blue-200 text-caeduc-blue"/>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-black text-slate-800">Alcance de la plataforma de formación continua</h2>
            <p className="mt-1 text-sm text-slate-500">Accesos acumulados a los cursos, conferencias y talleres del Aula Virtual (contador de reproducciones del aula, desde su inicio). En el informe aparece como sección propia y en la síntesis. Déjalo en blanco o en 0 para no incluirlo.</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="labores-alcance" className="block text-sm font-extrabold text-slate-700">Accesos a capacitaciones</label>
                <input
                  id="labores-alcance"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={alcance}
                  onChange={e => setAlcance(e.target.value)}
                  onBlur={() => { if (!alcanceEnVivo) guardarAjuste(CLAVE_ALCANCE, { asistentes: Number(alcance) > 0 ? Math.round(Number(alcance)) : null }); }}
                  className={inputClass.replace('w-full', 'w-48')}
                />
              </div>
              <p className="pb-2 text-xs text-slate-500">{alcanceEnVivo
                ? 'Cifra leída en vivo del Aula Virtual. Si la cambias, el cambio solo se usa en este informe.'
                : `Cifra escrita a mano (se guarda para la próxima vez). Para leerla en vivo del aula, ejecuta ${SQL_ALCANCE} en Supabase.`}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-800"><Award size={19} className="text-caeduc-blue"/> Avales del período</h2>
              <p className="text-xs text-slate-500">Solicitudes por fecha de recepción; aprobados por fecha de aprobación.</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tarjeta valor={resumenAvales.solicitados} etiqueta="Avales solicitados" tono="border-slate-200 text-caeduc-blueDark"/>
              <Tarjeta valor={resumenAvales.aprobados} etiqueta="Avales aprobados" tono="border-emerald-200 text-emerald-700"/>
              <Tarjeta valor={resumenAvales.rechazados} etiqueta="Rechazados" tono="border-red-200 text-red-700"/>
              <Tarjeta valor={resumenAvales.enProceso} etiqueta="En proceso" tono="border-amber-200 text-amber-700"/>
            </div>
            {resumenAvales.listaAprobados.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold text-caeduc-blue">Ver los {resumenAvales.listaAprobados.length} avales aprobados que irán en el informe</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr><th className="px-2 py-2">Aval</th><th className="px-2 py-2">Actividad</th><th className="px-2 py-2">Tipo</th><th className="px-2 py-2">Modalidad</th><th className="px-2 py-2 text-right">Aprobado</th></tr>
                    </thead>
                    <tbody>
                      {resumenAvales.listaAprobados.map(aval => (
                        <tr key={aval.id} className="border-t border-slate-100">
                          <td className="whitespace-nowrap px-2 py-2 font-bold text-slate-700">{aval.correlativo || '—'}</td>
                          <td className="px-2 py-2"><p className="font-bold text-slate-800">{aval.activity_name || aval.topic || 'Actividad sin nombre'}</p><p className="text-xs text-slate-500">{aval.institution || aval.applicant_name}</p></td>
                          <td className="px-2 py-2 text-slate-600">{aval.activity_type || '—'}</td>
                          <td className="px-2 py-2 text-slate-600">{aval.modality || '—'}</td>
                          <td className="whitespace-nowrap px-2 py-2 text-right text-slate-600">{fechaCorta(aval.fechaAprobacion)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>

          {comparativa && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-black text-slate-800"><BarChart3 size={19} className="text-caeduc-blue"/> Comparativo con {comparativa.anioAnterior}</h2>
                <p className="text-xs text-slate-500">Mismas fechas en ambos años: {fechaLarga(comparativa.ventana.actual.desde).replace(/ de \d{4}$/, '')} al {fechaLarga(comparativa.ventana.actual.hasta).replace(/ de \d{4}$/, '')}.</p>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr><th className="px-2 py-2">Indicador</th><th className="px-2 py-2 text-right">{comparativa.anioAnterior}</th><th className="px-2 py-2 text-right">{comparativa.anioActual}</th><th className="px-2 py-2 text-right">Variación</th></tr>
                  </thead>
                  <tbody>
                    {comparativa.indicadores.map(item => (
                      <tr key={item.clave} className="border-t border-slate-100">
                        <td className="px-2 py-2 text-slate-700">{item.etiqueta}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-slate-600">{item.anterior === null ? '—' : new Intl.NumberFormat('es-GT').format(item.anterior)}</td>
                        <td className="px-2 py-2 text-right font-bold tabular-nums text-slate-800">{new Intl.NumberFormat('es-GT').format(item.actual)}</td>
                        <td className={`px-2 py-2 text-right font-bold tabular-nums ${item.variacion === null || item.variacion === 0 ? 'text-slate-400' : item.variacion > 0 ? 'text-emerald-700' : 'text-red-700'}`}>{textoVariacion(item.variacion)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-500">Actividades y participantes de {comparativa.anioAnterior}: tomados del informe «{comparativa.fuente}». Avales aprobados de {comparativa.anioAnterior}: total del mismo informe. Certificados y avales solicitados: registros del sistema con las mismas fechas.{certificadosAnterior === null ? ' No se pudieron leer los certificados del año anterior; aparecen como «—».' : ''}</p>
            </section>
          )}

          {sinTipo > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertCircle size={17} className="mt-0.5 shrink-0"/> {sinTipo === 1 ? 'Hay 1 actividad' : `Hay ${sinTipo} actividades`} sin tipo (taller, conferencia, diplomado...). Elígelo en la columna «Tipo»; si lo dejas así aparecerá como «—» en el informe.
            </p>
          )}

          {sinDato > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertCircle size={17} className="mt-0.5 shrink-0"/> {sinDato === 1 ? 'Hay 1 actividad' : `Hay ${sinDato} actividades`} sin número de participantes. Escríbelo en la tabla; si lo dejas vacío aparecerá como «Sin registro» y contará 0.
            </p>
          )}

          <section className="space-y-5">
            {resumen.meses.map(mes => {
              const delMes = actividades.filter(item => item.fecha.slice(0, 7) === mes.mes);
              return (
                <div key={mes.mes} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                    <h2 className="text-base font-black capitalize text-slate-800">{nombreMes(mes.mes)}</h2>
                    <p className="text-xs font-bold text-slate-500">
                      {mes.actividades.length} act. · {mes.enVivo} en vivo · {mes.aula} aula · <span className="text-caeduc-blue">{mes.total} beneficiados</span>
                    </p>
                  </div>
                  {delMes.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-slate-400">Sin actividades en vivo este mes.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[800px] text-sm">
                        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-2">Incluir</th>
                            <th className="px-2 py-2">Fecha</th>
                            <th className="px-2 py-2">Actividad</th>
                            <th className="px-2 py-2">Tipo</th>
                            <th className="px-2 py-2">Modalidad</th>
                            <th className="px-4 py-2 text-right">Participantes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {delMes.map(item => (
                            <tr key={item.clave} className={`border-t border-slate-100 ${item.incluir ? '' : 'opacity-50'}`}>
                              <td className="px-4 py-2">
                                <input type="checkbox" aria-label={`Incluir ${item.nombre}`} checked={item.incluir} onChange={e => guardarAjuste(item.clave, { incluir: e.target.checked })} className="h-4 w-4"/>
                              </td>
                              <td className="whitespace-nowrap px-2 py-2 text-slate-600">{fechaLarga(item.fecha).replace(/ de \d{4}$/, '')}</td>
                              <td className="px-2 py-2">
                                <p className="font-bold text-slate-800">{item.nombre}</p>
                                <p className="text-xs text-slate-500">
                                  <span className={`mr-1.5 rounded px-1.5 py-0.5 font-bold ${item.origen === 'aula' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>{item.origen === 'aula' ? 'Aula Virtual' : 'Solicitud (no está en el aula)'}</span>
                                  {item.lugar}
                                </p>
                              </td>
                              <td className="px-2 py-2">
                                <select
                                  aria-label={`Tipo de ${item.nombre}`}
                                  value={item.origenTipo ? item.tipo : ''}
                                  onChange={e => guardarAjuste(item.clave, { tipo: e.target.value || null })}
                                  className={`max-w-[11rem] rounded-lg border px-2 py-1.5 text-sm ${item.origenTipo ? 'border-slate-300' : 'border-amber-300 bg-amber-50 text-amber-800'}`}
                                >
                                  <option value="">{SIN_TIPO} — agregar</option>
                                  {TIPOS.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                                  {item.origenTipo && !TIPOS.includes(item.tipo) && <option value={item.tipo}>{item.tipo}</option>}
                                </select>
                                {item.origenTipo === 'deducido' && <p className="mt-0.5 text-[11px] text-slate-400">Sugerido por el nombre</p>}
                              </td>
                              <td className="px-2 py-2">
                                <select aria-label={`Modalidad de ${item.nombre}`} value={item.modalidad} onChange={e => guardarAjuste(item.clave, { modalidad: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                                  {MODALIDADES.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                                </select>
                              </td>
                              <td className="px-4 py-2 text-right">
                                <input
                                  key={`${item.clave}-${item.asistentes ?? ''}`}
                                  type="number"
                                  min="0"
                                  inputMode="numeric"
                                  aria-label={`Participantes de ${item.nombre}`}
                                  defaultValue={item.asistentes ?? ''}
                                  placeholder="Sin registro"
                                  onBlur={e => {
                                    const valor = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value)));
                                    if (valor !== item.asistentes) guardarAjuste(item.clave, { asistentes: valor });
                                  }}
                                  className={`w-28 rounded-lg border px-2 py-1.5 text-right text-sm tabular-nums ${item.asistentes === null ? 'border-amber-300 bg-amber-50' : 'border-slate-300'}`}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-slate-600">
              <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600"/>
              Firma: {firmante?.nombre} · {firmante?.cargo}. Período {etiquetaPeriodo(desde, hasta)}.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => generar('vista')} disabled={!!generando} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                <Eye size={17}/> Vista previa
              </button>
              <button type="button" onClick={() => generar('pdf')} disabled={!!generando} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60">
                {generando === 'pdf' ? <Loader size={17} className="animate-spin"/> : <Download size={17}/>} Descargar PDF
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
