/* Datos de Corpas: la única lectura de la hoja "[Corpas] Fuente de datos" (y de Basis para la programática) y todos los cálculos
   de pauta y del seguimiento de CPL de Search Medicina. Los tableros (Resumen, Pauta y Seguimiento CPA Medicina) usan este archivo
   y solo se ocupan de dibujar. CORPAS.cargar('pauta' | 'sem' | 'sem','extra' | ambos) devuelve una promesa; luego se usan CORPAS.pauta y CORPAS.sem.
   Cada pestaña se descarga una sola vez por página aunque la pidan la pauta y el seguimiento. */
const CORPAS = (() => {
const SHEET_ID = '12-tP-61OKnLdx1wONS0YT0q7O19eZ8V3ZrTDChOmyGo';
const BASIS_ID = '1vZE-bg0BTrVv2Bn8OqjtH0whgv_XZVZz2KHfOzjz0Oo';
const MESES = ['','ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const vaciar = o => { if(Array.isArray(o)) o.length = 0; else Object.keys(o).forEach(k => delete o[k]) };

// ── Parsers y formato (compartidos) ──────────────────────────────────────────
function num(v){ if(typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v ?? '').replace(/[$\s%]/g,''); if(!s) return 0;
  return parseFloat(s.indexOf(',') >= 0 ? s.replace(/\./g,'').replace(',','.') : s.replace(/\./g,'')) || 0 }
function iso(v){ const m = String(v||'').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  const i = String(v||'').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  return i ? `${i[1]}-${i[2].padStart(2,'0')}-${i[3].padStart(2,'0')}` : '' }
function norm(s){ return String(s||'').trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'') }
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fCOP = n => (n && isFinite(n)) ? '$' + Math.round(n).toLocaleString('es-CO') : '—';
const fN = n => (n && isFinite(n)) ? (Math.abs(n) < 10 && n % 1 ? n.toLocaleString('es-CO',{maximumFractionDigits:1}) : Math.round(n).toLocaleString('es-CO')) : '—';
const fP = n => (n === null || !isFinite(n)) ? '—' : (n*100).toLocaleString('es-CO',{maximumFractionDigits:1}) + '%';
const div = (a,b) => b ? a/b : null;
const fDate = s => { const p = s.split('-'); return `${+p[2]} ${MESES[+p[1]]}` };
function days(a,b){ return Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1 }
function addDays(s,n){ const d = new Date(Date.parse(s) + n*864e5); return d.toISOString().slice(0,10) }
function weekStart(s){ const d = new Date(Date.parse(s)); const w = (d.getUTCDay() + 6) % 7; return addDays(s, -w) }
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*6e4).toISOString().slice(0,10) };
function cls(p){ return p === null ? 't-mute' : p >= .8 ? 't-pos' : p >= .5 ? 't-mid' : 't-neg' }
function bgc(p){ return p >= .8 ? 'bg-pos' : p >= .5 ? 'bg-mid' : 'bg-neg' }
function difCls(d){ return d === null ? 't-mute' : Math.abs(d) <= .1 ? 't-pos' : Math.abs(d) <= .25 ? 't-mid' : 't-neg' }
const util = { SHEET_ID, BASIS_ID, MESES, num, iso, norm, esc, fCOP, fN, fP, div, fDate, days, addDays, weekStart, todayISO, cls, bgc, difCls };

// ── Carga (CSV en la web; JSONP abriendo el archivo local, sin CORS) ───────────
let SEQ = 0;

function gvizRows(res){
  if(res?.status !== 'ok' || !res.table) throw new Error('Respuesta inválida de Google Sheets');
  const cols = res.table.cols || [];
  return (res.table.rows || []).map(row => cols.map((col, i) => { const c = row.c?.[i];
    if(!c || c.v === null || c.v === undefined) return '';
    if(col.type === 'date' || col.type === 'datetime'){ if(c.f) return c.f; const m = String(c.v).match(/^Date\((\d+),(\d+),(\d+)/); if(m) return `${m[3]}/${+m[2]+1}/${m[1]}` }
    return c.v }));
}
// En la web se lee CSV (trae todas las celdas). Abriendo el archivo local no hay CORS, así que se usa
// JSONP, que deja vacías las celdas de tipo distinto al resto de la columna.
// En la web se lee CSV (trae todas las celdas). Abriendo el archivo local no hay CORS, así que se usa
// JSONP, que deja vacías las celdas de tipo distinto al resto de la columna.
const TABS = {};
function fetchTab(src){
  const k = (src.sheet || SHEET_ID) + ':' + src.gid;
  const p = TABS[k] = TABS[k] || (location.protocol.startsWith('http') ? fetchCSV(src) : fetchJSONP(src));
  return p.then(r => src.head ? r : r.slice(1)) }
function fetchCSV({gid, tq, sheet}){ return new Promise((ok, ko) => {
  const u = `https://docs.google.com/spreadsheets/d/${sheet || SHEET_ID}/gviz/tq?tqx=out:csv&gid=${gid}&headers=1${tq ? '&tq=' + encodeURIComponent(tq) : ''}&_=${Date.now()}`;
  Papa.parse(u, {download:true, header:false, skipEmptyLines:true, complete: r => ok(r.data), error: ko }) }) }
function fetchJSONP({gid, tq, sheet}){ return new Promise((ok, ko) => {
  const cb = `__corpas_${Date.now()}_${++SEQ}`, s = document.createElement('script');
  const t = setTimeout(() => { cleanup(); ko(new Error('timeout')) }, 30000);
  const cleanup = () => { clearTimeout(t); s.remove(); delete window[cb] };
  window[cb] = r => { cleanup(); try{ ok([(r.table?.cols || []).map(c => c.label), ...gvizRows(r)]) } catch(e){ ko(e) } };
  const u = new URL(`https://docs.google.com/spreadsheets/d/${sheet || SHEET_ID}/gviz/tq`);
  u.searchParams.set('tqx', `out:json;responseHandler:${cb}`); u.searchParams.set('gid', gid); u.searchParams.set('headers', '1'); u.searchParams.set('_', Date.now());
  if(tq) u.searchParams.set('tq', tq);
  s.src = u.toString(); s.async = true; s.onerror = () => { cleanup(); ko(new Error('red')) }; document.head.appendChild(s) }) }
// columnas por nombre (la sincronización con HubSpot puede cambiar el orden)

function colsDe(rows, spec){ const h = (rows[0] || []).map(x => norm(x)), c = {};
  Object.entries(spec).forEach(([k, lbl]) => { c[k] = h.indexOf(norm(lbl)); if(c[k] === -1) throw new Error('Falta la columna ' + lbl) });
  return c }

// ════════════════════════════ PAUTA ════════════════════════════
const pauta = (() => {
const SRC = {
  rg:       { gid: 1686215180 },                 // RESUMEN GENERAL
  metas:    { gid: 913150849 },                  // METAS
  contacts: { gid: 929744023, head: true },      // HUBSPOT_CONTACTS (todas las fuentes)
  deals:    { gid: 546568239, head: true },      // HUBSPOT_DEALS (todas las fuentes)
  homolog:  { gid: 1352187874, head: true },     // HOMOLOGACION
  bData:    { gid: 1846622423, sheet: BASIS_ID }, // Basis: por campaña y día
  bCrea:    { gid: 2060159071, sheet: BASIS_ID }, // Basis: por creativo y día
};
// Las metas y presupuestos salen solo de este periodo; las fechas del tablero no cambian con él.
const META_PER = '2027-1';
// Con el botón del periodo encendido la meta es la total del periodo; lo logrado se sigue contando por las fechas elegidas.
const opt = { metaTotal: true };
const NIVELES = ['Pregrado','Posgrado','Educación Continuada','General'];
const CANALES = ['Facebook','Google','TikTok','Programática'];
const RAW = [], METAS = [], PERIODOS = {}, DISP = {}, BRAND = [], BRAND_METAS = [], HOM = {}, BASIS = [], BASIS_CREA = [], FUE = [];
const CANAL_ORDER = CANALES, CANAL_LBL = {Facebook:'Meta Ads', Google:'Google Ads', TikTok:'TikTok', 'Programática':'Programática'};

// ── Homologación ─────────────────────────────────────────────────────────────
// La llave ignora tildes, signos, mayúsculas y espacios. HOMOLOGACION ya unifica casi todo
// (y el normalizador de HubSpot la aplica al CRM); aquí van solo las diferencias que quedan.
const pkey = s => norm(s).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const PROG_CANON = [
  ['Maestria en Administración de empresas (MBA)', ['Maestría en Administración de empresas', 'MBA']],
  ['Premédico', ['Pre-Médico', 'Pre Médico']],
  ['Curso Bls Acls', ['Curso Soporte Vital Básico y Avanzado (BLS y ACLS)']],
  ['Diplomado Sustancias', ['Diplomado en Aplicación Segura y avanzada de sustancias Modelantes', 'Diplomado Aplicación Segura y Avanzada de Sustancias']],
  ['Especialización en Terapeuticas Alternativas y Farmacología Vegetal', []],
  ['Especialización en Sistemas de Garantia y Auditoria de Servicios de Salud', []],
];
const ALIAS = {};
PROG_CANON.forEach(([c, al]) => [c, ...al].forEach(n => ALIAS[pkey(n)] = c));
const SIN_PROG = 'Sin programa definido';
function prog(s){ // llave del programa; guarda el nombre a mostrar (el que tenga más tildes)
  let t = String(s||'').trim() || SIN_PROG;
  // "General" (pauta) y "Campaña general Pregrados/Posgrados" (metas) son la misma campaña general del nivel
  if(/^(GENERAL|CAMPANA GENERAL( PREGRADOS| POSGRADOS)?)$/.test(pkey(t))) t = 'Campaña general';
  const canon = ALIAS[pkey(t)], k = pkey(canon || t);
  const acc = x => (String(x).match(/[^\x00-\x7F]/g)||[]).length;
  if(canon) DISP[k] = canon; else if(!DISP[k] || acc(t) > acc(DISP[k])) DISP[k] = t;
  return k }
const D = k => DISP[k] || k;
// Campañas de leads sin programa: se quedan en su nivel (se pueden repartir)
const esGeneral = nm => /^(GENERAL|CAMPANA GENERAL)/.test(pkey(nm));
// Branding, eventos y programática van a su propia sección (el quiz de Medicina es un programa de pregrado; el Quiz Vocacional ya viene como modalidad Branding)
const esBranding = (mod, nm) => norm(mod) === 'BRANDING' || /BRANDING|PROGRAMATICA|EVENTO/.test(pkey(nm));
const grupoBrand = nm => /PROGRAMATICA/.test(pkey(nm)) ? 'Programática' : /EVENTO/.test(pkey(nm)) ? 'Eventos' : 'Branding';
const nivelDe = s => { const t = norm(s);
  if(t.includes('POSGRADO')) return 'Posgrado'; if(t.startsWith('PREGRADO') || t.startsWith('PREMEDICO')) return 'Pregrado';
  if(t.startsWith('EDUCACION CONTINUADA')) return 'Educación Continuada'; if(t === 'GENERAL') return 'General'; return '' };
// el nombre manda: una maestría es posgrado aunque la pauta o HOMOLOGACION digan otra cosa
function nivelPorNombre(nm, otro){ const k = pkey(nm);
  if(/^(ESPECIALIZ|MAESTR|DOCTOR)/.test(k)) return 'Posgrado';
  if(/^(PREGRADO|PREMEDICO)/.test(k)) return 'Pregrado';
  if(/^(DIPLOMADO|CURSO|CONGRESO|MASTERCLASS|PROFESIONALIZACION|SEMINARIO|TALLER)/.test(k)) return 'Educación Continuada';
  return otro || '' }
function grupoDe(niv, nm, gen){
  if(gen) return 'Campañas generales';
  if(pkey(nm) === pkey(SIN_PROG)) return SIN_PROG;
  if(niv === 'Pregrado') return 'Pregrados';
  if(niv === 'Educación Continuada') return 'Cursos y diplomados';
  if(/^ESPECIALIZ/.test(pkey(nm))) return 'Especializaciones';
  if(/^MAESTR/.test(pkey(nm))) return 'Maestrías';
  if(/^DOCTOR/.test(pkey(nm))) return 'Doctorados';
  return 'Otros posgrados' }
const GEN_ORDER = ['Otros posgrados', SIN_PROG, 'Campañas generales'];
function canal(s){ const t = norm(s);
  if(t.startsWith('FACEBOOK') || t.startsWith('META') || t.startsWith('INSTAGRAM')) return 'Facebook';
  if(t === 'GOOGLE' || t.startsWith('GOOGLE ADS') || t.startsWith('GOOGLE_ADS')) return 'Google';
  if(t.startsWith('TIKTOK')) return 'TikTok'; if(t.startsWith('PROGRAMATICA')) return 'Programática';
  return 'Otro' }
const esOrganico = s => /ORGANICO|PAGINA WEB/.test(norm(s));
const perDe = v => { const m = String(v||'').trim().match(/^(\d{4})-0?(\d{1,2})$/); return m ? m[1] + '-' + m[2] : String(v||'').trim() };

// ── Carga ────────────────────────────────────────────────────────────────────
function cargar(){
  const op = src => fetchTab(src).catch(() => []);   // Basis es opcional: si falla, el resto carga
  return Promise.all([fetchTab(SRC.rg), fetchTab(SRC.metas), fetchTab(SRC.contacts), fetchTab(SRC.deals), fetchTab(SRC.homolog), op(SRC.bData), op(SRC.bCrea)])
    .catch(e => { console.error(e); throw new Error('No se pudo leer la hoja de Corpas') })
    .then(([rg, metas, contacts, deals, homolog, bData, bCrea]) => {
      vaciar(BASIS); vaciar(BASIS_CREA); bData.forEach(x => BASIS.push(x)); bCrea.forEach(x => BASIS_CREA.push(x));
      build(rg, metas, contacts, deals, homolog) });
}

function build(rg, metas, contacts, deals, homolog){
  [RAW, METAS, FUE, BRAND, BRAND_METAS, PERIODOS, DISP, HOM].forEach(vaciar);
  const row = o => { const r = { inv:0, lp:0, lc:0, pre:0, ins:0, adm:0, mat:0, per:'', ...o }; if(r.lc && r.medio) r[lcKey(r.medio)] = r.lc; RAW.push(r) };
  // HOMOLOGACION: Campaña | Programa | Modalidad → nivel de cada programa (para el CRM)
  const ch = colsDe(homolog, {prog:'Programa', mod:'Modalidad'});
  homolog.slice(1).forEach(x => { const n = nivelDe(x[ch.mod]); if(x[ch.prog] && n && n !== 'General') HOM[pkey(x[ch.prog])] = HOM[pkey(x[ch.prog])] || n });
  const nivelCRM = (nm, cuenta) => nm ? nivelPorNombre(nm, HOM[pkey(ALIAS[pkey(nm)] || nm)] || nivelDe(cuenta)) : nivelDe(cuenta);

  // RESUMEN GENERAL: Fecha | Campaña | Inversión | Leads plataforma | Medio | Programa | Modalidad
  rg.forEach(x => {
    const d = iso(x[0]), nm = String(x[5]||'').trim(), mod = String(x[6]||'').trim(), medio = canal(x[4]);
    if(!d || !nm) return;
    if(esBranding(mod, nm)){ BRAND.push({ d, niv: '', nm, grupo: grupoBrand(nm), tipo: /EVENTO/.test(pkey(nm)) ? 'Evento' : 'Branding', medio, inv: num(x[2]), lp: num(x[3]) }); return }
    const niv = nivelPorNombre(nm, nivelDe(mod)); if(!niv) return;
    const gen = esGeneral(nm), pk = prog(nm);
    row({ src:'rg', d, niv, pk, gen, grp: grupoDe(niv, nm, gen), medio, inv: num(x[2]), lp: num(x[3]) });
  });
  // METAS: Periodo | Inicio | Fin | Programa | Modalidad | Meta leads | Meta matrículas | % conv | Presupuesto
  metas.forEach(x => {
    const per = String(x[0]||'').trim(), ini = iso(x[1]), fin = iso(x[2]), nm = String(x[3]||'').trim(), mod = String(x[4]||'').trim();
    if(!per || !ini || !fin || !nm) return;
    PERIODOS[per] = PERIODOS[per] || [ini, fin]; if(ini < PERIODOS[per][0]) PERIODOS[per][0] = ini; if(fin > PERIODOS[per][1]) PERIODOS[per][1] = fin;
    if(esBranding(mod, nm)){ BRAND_METAS.push({ per, ini, fin, niv: 'Branding', grupo: grupoBrand(nm), ppto: num(x[8]) }); return }
    const niv = nivelPorNombre(nm, nivelDe(mod)); if(!niv) return;
    const gen = esGeneral(nm), pk = prog(nm);
    METAS.push({ per, ini, fin, niv, pk, gen, grp: grupoDe(niv, nm, gen), ppto: num(x[8]), lm: num(x[5]), mm: num(x[6]) });
  });
  // HUBSPOT_CONTACTS: todas las fuentes van a la comparación; las de pauta, al embudo
  const cc = colsDe(contacts, {d:'Create Date', canal:'Canal de Ingreso', pauta:'Lead de Pauta', cuenta:'Cuenta Maestra', per:'Periodo Académico Universitario', prog:'Programa de interés', st:'Lead Status'});
  // Lead Status del CRM → etapa de gestión del lead
  const stKey = v => { const t = norm(v); return !t ? 'lsV' : /^NO CONTESTA/.test(t) ? 'lsN' : /^DESISTE/.test(t) ? 'lsD' : /^INTERESADO/.test(t) ? 'lsI' : /INSCRI|HOMOLOG/.test(t) ? 'lsP' : 'lsS' };
  contacts.slice(1).forEach(x => {
    const d = iso(x[cc.d]), nm = String(x[cc.prog]||'').trim(), niv = nivelCRM(nm, x[cc.cuenta]), per = perDe(x[cc.per]);
    if(!d || !niv) return;
    const pauta = String(x[cc.pauta]).trim() === '1';
    FUE.push({ d, per, niv, fu: pauta ? 'Pauta' : esOrganico(x[cc.canal]) ? 'Orgánico' : 'Otras fuentes', lc: 1, mat: 0 });
    if(!pauta) return;
    const pk = prog(nm);
    row({ src:'crm', d, per, niv, pk, gen:false, grp: grupoDe(niv, D(pk), false), medio: canal(x[cc.canal]), lc: 1, [stKey(x[cc.st])]: 1 });
  });
  // HUBSPOT_DEALS: etapas acumulativas (inscrito → documentos → entrevista → pendiente de pago → matriculado)
  const cd = colsDe(deals, {d:'Created At', won:'Closed Won Date (Internal)', ins:'Aspirante Inscrito', pago:'Pendiente pago matrícula', mat:'Aspirante Matriculado',
    pauta:'Deal de pauta', canal:'Canal de Ingreso', cuenta:'Cuenta Maestra', per:'Periodo Académico Universitario', prog:'Programa de interés'});
  deals.slice(1).forEach(x => {
    const d = iso(x[cd.d]), nm = String(x[cd.prog]||'').trim(), niv = nivelCRM(nm, x[cd.cuenta]), per = perDe(x[cd.per]);
    if(!d || !niv) return;
    const pauta = String(x[cd.pauta]).trim() === '1', mat = String(x[cd.mat]).trim() === '1';
    // la matrícula cuenta en su fecha de cierre ganado (si es anterior a la creación o futura, en la de creación)
    const won = iso(x[cd.won]), dm = won && won >= d && won <= todayISO() ? won : d;
    if(mat) FUE.push({ d: dm, per, niv, fu: pauta ? 'Pauta' : esOrganico(x[cd.canal]) ? 'Orgánico' : 'Otras fuentes', lc: 0, mat: 1 });
    if(!pauta) return;
    const pk = prog(nm), b = { src:'adm', per, niv, pk, gen:false, grp: grupoDe(niv, D(pk), false), medio: canal(x[cd.canal]) };
    row({ ...b, d, pre: 1 });
    if(String(x[cd.ins]).trim() === '1') row({ ...b, d, ins: 1 });
    if(String(x[cd.pago]).trim() === '1') row({ ...b, d, adm: 1 });
    if(mat) row({ ...b, d: dm, mat: 1 });
  });
  RAW.forEach(r => { if(!r.gen) r.grp = grupoDe(r.niv, D(r.pk), false) });
  METAS.forEach(m => { if(!m.gen) m.grp = grupoDe(m.niv, D(m.pk), false) });
}


// Parte de una meta que entra en el filtro: con un periodo elegido, la meta completa de ese periodo;
// con fechas libres, proporcional a los días del rango que caen dentro de la meta.
function share(m, f){
  if(opt.metaTotal) return m.per === META_PER ? 1 : 0;
  const a = m.ini > f.desde ? m.ini : f.desde, b = m.fin < f.hasta ? m.fin : f.hasta;
  return a > b ? 0 : days(a, b) / days(m.ini, m.fin) }
const enRango = (r, f) => r.d >= f.desde && r.d <= f.hasta;
const pasa = (r, f) => enRango(r, f) && (!f.niv || r.niv === f.niv) && (!f.medio || r.medio === f.medio);

// ── Cálculo ──────────────────────────────────────────────────────────────────
const Z = () => ({inv:0, invG:0, lp:0, lc:0, pre:0, ins:0, adm:0, mat:0, ppto:0, lm:0, mm:0, lcF:0, lcG:0, lcT:0, lcL:0, lcP:0, lcO:0, lsV:0, lsN:0, lsS:0, lsI:0, lsP:0, lsD:0});
// leads CRM por medio (columnas de la tabla de programas; no se reparten)
const LCM = [['lcF','Meta'],['lcG','Google'],['lcT','TikTok'],['lcL','LinkedIn'],['lcP','Programática'],['lcO','Otros']];
const lcKey = m => { const t = norm(m); return /FACE|META|INSTA/.test(t) ? 'lcF' : /GOOGLE/.test(t) ? 'lcG' : /TIKTOK/.test(t) ? 'lcT' : /LINKEDIN/.test(t) ? 'lcL' : /PROGRAM/.test(t) ? 'lcP' : 'lcO' };
const NUM = Object.keys(Z());
function add(a, b){ NUM.forEach(k => a[k] += b[k] || 0); return a }
function M(e){ return { ...e, dif: e.lp ? e.lc/e.lp - 1 : null, cplP: div(e.inv, e.lp), cplC: div(e.inv, e.lc), cpp: div(e.inv, e.pre), cpi: div(e.inv, e.ins), cpa: div(e.inv, e.adm), cpm: div(e.inv, e.mat),
  conv: div(e.mat, e.lc), cumL: div(e.lc, e.lm), cumM: div(e.mat, e.mm), cumI: div(e.inv, e.ppto) } }

function entradas(f){
  const E = {}, get = (niv, pk, grp, gen) => { const k = niv + '|' + pk; return E[k] = E[k] || { ...Z(), niv, pk, grp, gen } };
  RAW.forEach(r => { if(pasa(r, f)) add(get(r.niv, r.pk, r.grp, r.gen), r) });
  if(!f.medio) METAS.forEach(m => {
    if(m.per !== META_PER) return; if(f.niv && m.niv !== f.niv) return;
    const s = share(m, f); if(!s) return;
    const e = get(m.niv, m.pk, m.grp, m.gen);
    e.ppto += m.ppto * s; e.lm += m.lm * s; e.mm += m.mm * s });
  const list = Object.values(E);
  return list.filter(e => (!f.grp || e.grp === f.grp) && (!f.prog || e.pk === f.prog));
}
function filasRango(f){ return RAW.filter(r => pasa(r, f) && (!f.grp || r.grp === f.grp) && (!f.prog || r.pk === f.prog)) }
function groupRows(rows, keyFn){ const g = {}; rows.forEach(r => { const k = keyFn(r); g[k] = g[k] || Z(); add(g[k], r) }); return g }

// Branding, eventos y programática (sección aparte: fuera de los costos del embudo y de la tabla de programas).
// Sin nivel: solo se suman en la vista de todos los niveles. Devuelve las filas del rango, los medios con inversión,
// el desglose por grupo y los totales (inversión, leads plataforma y presupuesto).
const enBrand = (r, f) => !f.niv && r.d >= f.desde && r.d <= f.hasta && (!f.medio || r.medio === f.medio);
function brand(f){
  const rows = BRAND.filter(r => r.inv && enBrand(r, f)), metas = BRAND_METAS.filter(m => m.per === META_PER && (!f.niv || !m.niv || m.niv === f.niv) && (!f.mod || !m.mod || m.mod === f.mod));
  const medios = CANAL_ORDER.filter(c => rows.some(r => r.medio === c && r.inv));
  const conLp = rows.some(r => r.lp), G = {};
  rows.forEach(r => { const g = G[r.grupo] = G[r.grupo] || {inv:0, lp:0, ppto:0, items:{}};
    const it = g.items[r.nm] = g.items[r.nm] || {inv:0, lp:0, tipo:r.tipo, med:{}, dias:new Set()};
    g.inv += r.inv; it.inv += r.inv; g.lp += r.lp || 0; it.lp += r.lp || 0; it.med[r.medio] = (it.med[r.medio] || 0) + r.inv; if(r.inv) it.dias.add(r.d) });
  metas.forEach(m => { const s = share(m, f); if(!s) return;
    const g = G[m.grupo] = G[m.grupo] || {inv:0, lp:0, ppto:0, items:{}}; g.ppto += m.ppto * s });
  const tot = Object.values(G).reduce((a, g) => (a.inv += g.inv, a.lp += g.lp, a.ppto += g.ppto, a), {inv:0, lp:0, ppto:0});
  return { rows, medios, conLp, G, tot };
}

// ── Pauta vs orgánico y otras fuentes (CRM de todas las fuentes) ─────────────
const FUENTES = ['Pauta', 'Orgánico', 'Otras fuentes'];
// Leads y matrículas del CRM por fuente en el rango y nivel pedidos: totales, por mes y por nivel
function fuentes(f){
  const Zf = () => ({lc:0, mat:0}), mk = () => Object.fromEntries(FUENTES.map(k => [k, Zf()]));
  const T = mk(), MES = {}, NIV = {};
  FUE.filter(r => r.d >= f.desde && r.d <= f.hasta && (!f.niv || r.niv === f.niv)).forEach(r => {
    const m = r.d.slice(0,7); MES[m] = MES[m] || mk(); NIV[r.niv] = NIV[r.niv] || mk();
    [T[r.fu], MES[m][r.fu], NIV[r.niv][r.fu]].forEach(x => { x.lc += r.lc; x.mat += r.mat }) });
  return { T, MES, NIV };
}

// ── Programática · Basis DSP (por fechas del rango) ──────────────────────────
// Campañas: Date | Campaign | … | Imps. Won (7) | Clicks (8) | … | Adv. Spend (15)
// Creativos: Date | Creative ID | Name | Size | Type | … | Campaign Name (6) | … | Imps (8) | Clicks (9) | … | Adv. Spend (14) | … | Preview URL (18)
function basis(f){
  const enR = x => { const d = iso(x[0]); return d && d >= f.desde && d <= f.hasta };
  const camp = {}, tipo = {}, crea = {}, T = {imp:0, clk:0, inv:0};
  BASIS.filter(enR).forEach(x => { const k = String(x[1]||'').trim(), c = camp[k] = camp[k] || {imp:0, clk:0, inv:0};
    const v = {imp: num(x[7]), clk: num(x[8]), inv: num(x[15])}; ['imp','clk','inv'].forEach(z => { c[z] += v[z]; T[z] += v[z] }) });
  BASIS_CREA.filter(enR).forEach(x => { const id = String(x[1]||'').trim(), tp = String(x[4]||'banner').trim().toLowerCase() || 'banner';
    const v = {imp: num(x[8]), clk: num(x[9]), inv: num(x[14])};
    const t = tipo[tp] = tipo[tp] || {imp:0, clk:0, inv:0}; ['imp','clk','inv'].forEach(z => t[z] += v[z]);
    const c = crea[id] = crea[id] || {id, nm: String(x[2]||'').trim(), tp, camp: String(x[6]||'').trim(), size: String(x[3]||'').trim(), prev: String(x[18]||'').trim(), imp:0, clk:0, inv:0};
    ['imp','clk','inv'].forEach(z => c[z] += v[z]) });
  return { camp, tipo, crea, T };
}

return { META_PER, opt, NIVELES, CANALES, RAW, METAS, FUE, BRAND, BRAND_METAS, PERIODOS, DISP, HOM, BASIS, BASIS_CREA, CANAL_ORDER, CANAL_LBL, SIN_PROG, GEN_ORDER, FUENTES, LCM,
  prog, D, pkey, cargar, share, enRango, pasa, Z, NUM, add, M, entradas, filasRango, groupRows, enBrand, brand, fuentes, basis };
})();

// ════════════════════════════ SEGUIMIENTO CPL · SEARCH MEDICINA ════════════════════════════
const sem = (() => {
const SRC = {
  rg:       { gid: 1686215180 },              // RESUMEN GENERAL: Fecha | Campaña | Inversión | Leads plataforma | Medio | Programa | Modalidad
  contacts: { gid: 929744023, head: true },   // HUBSPOT_CONTACTS
};

const GOAL = 50000, WARN = 60000;             // objetivo de CPL CRM (principal) y de CPL Google (primero), y umbral de alerta (COP)
const OPT_DATE = '2026-10-08';
const CAMP_RE = /_search_pregrado-medicina/i;  // todas las temporadas de Search pregrado Medicina
const PROG_KEY = 'PREGRADO MEDICINA';
const EVENTOS = [                             // fecha ISO, texto corto (tabla y gráfico), detalle (bitácora)
  ['2026-10-01', 'Reactivación', 'Se reactiva la campaña con presupuesto bajo (~$160.000 al día).'],
  ['2026-10-05', 'Presupuesto $865k', 'Presupuesto diario a $865.229.'],
  ['2026-10-06', 'CPA objetivo $55k', 'CPA objetivo de Google de $75.000 a $55.000.'],
  ['2026-10-08', 'Optimización', '46 negativas (universidades sin medicina, otras carreras, sin intención); marca de amplia a frase y exacta + «corpas medicina»; pausa de genéricas caras y de «universidad militar medicina»; solo presencia en Bogotá y Cundinamarca; sitelinks propios a medicina-leadgen; exclusión de 65+; fuera la promoción y el callout de descuento.'],
  ['2026-10-14', 'Negativas', 'Revisión de términos (8–12 oct): negativas fucs, manuela beltrán, «uan medicina», «medicina forense», becas y posgrado(s).'],
  ['2026-10-20', 'Negativas 2', 'Negativas de competidores (sanitas, unisanitas, areandina, udca, el bosque, antonio nariño) y de posgrado (interna, alternativa); pausa de «universidad antonio nariño medicina» y «medicina alternativa corpas».'],
  ['2026-10-31', 'Marca $70k', 'Grupo de marca: CPA objetivo de $50.000 a $70.000, anuncio nuevo (3 títulos «Juan N. Corpas» fijados en posición 1), 9 keywords de marca general («corpas», «universidad corpas», «unicorpas»…) y negativas de marca en «category»; 2 sitelinks y 4 callouts nuevos; negativas de dirección, teléfono y epidemiología.'],
  ['2026-11-02', 'Genéricas $55k', 'Grupo «category»: CPA objetivo de $50.000 a $55.000 y anuncio con mensaje de financiación (crédito, becas, pronto pago); 20 negativas de competidores (cooperativa, sabana, los andes, del bosque, area andina, militar, uan, unal, distrital, ucundinamarca…); 11 municipios lejanos de Cundinamarca excluidos.'],
  ['2026-11-05', 'UTM 2027-1', 'Plantilla de seguimiento: utm_campaign pasa de …pregrado-medicina-2026-2 a …pregrado-medicina-2027-1, más utm_id={campaignid} y parámetro utmcampaign. No toca la puja. Revisión 2-4 nov: gasto $1,35 M/día (presupuesto $865k), CPL Google $90.782 y CRM $98.421; el grupo de marca pasó de ~$120k/día a ~$500k/día con CPC de $2.800 a $4.300.'],
  ['2026-11-05', 'Marca $45k · Genéricas $50k', 'Bajar costo: CPA objetivo marca $70.000 → $45.000 y «category» $55.000 → $50.000; «corpas», «unicorpas» y «jcorpas» solo en exacta (se quita la frase); 21 negativas de otros programas (música, lenguas, premédico, especialización, maestría, mba, salud pública, medicina familiar/interna…); General Pregrados: grupo de marca institucional en pausa y 29 negativas exactas de marca (Medicina queda dueña de la marca).'],
  ['2026-11-10', 'Limpieza de términos', 'Diagnóstico: 1-9 nov ~35 % del gasto en universidades sin medicina (CPL $115k). 110 negativas (tolima, unicoc, cun, ecci, «universidades», inscripciones genéricas, especialidades…; se dejan las que convierten bajo $70k); 19 genéricas long-tail de amplia a frase (solo «medicina» en amplia); pausa de «precio semestre de medicina en colombia», «juan n corpas» y «fundación universitaria juan n corpas»; utm_term del anuncio «category» corregido. CPA objetivo sin cambios.'],
];
// Periodos académicos. 2027-1 arranca el 1 de octubre (pauta oct–ene en presupuesto-2027-1; el fin, de la pestaña METAS).
// 2026-2: corte del informe de cierre (../informes/corpas-informe-cierre-20262). 2026-1: pestaña METAS, cortado antes de 2026-2.
const PERIODOS = [
  ['2027-1', '2026-10-01', '2027-02-28'],
  ['2026-2', '2026-02-15', '2026-08-20'],
  ['2026-1', '2025-09-01', '2026-02-14'],
];
const PER_DEF = '2027-1';

// ── Parsers y formato propios del seguimiento (distintos a los de la pauta: 0 se muestra como 0 y la división vacía es NaN) ──
const pkey = s => norm(s).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
// HubSpot escribe el canal como «google» (desde el 29 oct) o «Google Ads»; «Google Orgánico» no es pauta

const esGoogle = s => { const t = norm(s); return t === 'GOOGLE' || t.startsWith('GOOGLE ADS') || t.startsWith('GOOGLE_ADS') };
const fN = n => (n && isFinite(n)) ? Math.round(n).toLocaleString('es-CO') : '0';
const fN1 = n => isFinite(n) ? n.toLocaleString('es-CO',{maximumFractionDigits:1}) : '—';
const div = (a,b) => b ? a/b : NaN;
function est(v){ return !isFinite(v) ? ['Sin leads','st-mute'] : v <= GOAL ? ['En meta','st-pos'] : v <= WARN ? ['Cerca','st-mid'] : ['Fuera de meta','st-neg'] }
function tcls(v){ return !isFinite(v) ? 't-mute' : v <= GOAL ? 't-pos' : v <= WARN ? 't-mid' : 't-neg' }
function bcls(v){ return v <= GOAL ? 'bg-pos' : v <= WARN ? 'bg-mid' : 'bg-neg' }

// ── Carga ────────────────────────────────────────────────────────────────────
const DAYS = {}, S = { last: '', crmHoy: 0, extra: null };
// cuota de impresiones y competencia: archivo que genera scripts/google/corpas_medicina_search_extra.py (repo Meta-Ads-CLI)
const EXTRA_URL = '../data/seguimiento-medicina-search.json';
const cargarExtra = () => fetch(EXTRA_URL + '?_=' + Date.now()).then(r => r.ok ? r.json() : null).catch(() => null).then(x => { S.extra = x });
function cargar(){
  return Promise.all([fetchTab(SRC.rg), fetchTab(SRC.contacts)])
    .catch(e => { console.error(e); throw new Error('No se pudo leer la hoja de Corpas') })
    .then(([rg, contacts]) => build(rg, contacts));
}

function build(rg, contacts){
  vaciar(DAYS); const day = d => DAYS[d] = DAYS[d] || {d, inv: 0, lp: 0, lc: 0};
  rg.forEach(x => { const d = iso(x[0]), nm = String(x[1]||'').trim();
    if(!d || !CAMP_RE.test(nm) || !norm(x[4]).startsWith('GOOGLE')) return;
    const r = day(d); r.inv += num(x[2]); r.lp += num(x[3]) });
  S.last = Object.keys(DAYS).filter(d => DAYS[d].inv > 0).sort().pop() || todayISO();
  const cc = colsDe(contacts, {d:'Create Date', canal:'Canal de Ingreso', pauta:'Lead de Pauta', prog:'Programa de interés'});
  S.crmHoy = 0;
  contacts.slice(1).forEach(x => { const d = iso(x[cc.d]);
    if(!d || String(x[cc.pauta]).trim() !== '1' || !esGoogle(x[cc.canal]) || pkey(x[cc.prog]) !== PROG_KEY) return;
    if(d > S.last){ S.crmHoy++; return }          // leads de días que la pauta todavía no reporta
    day(d).lc += 1 });
  // días corridos con 7 días acumulados
  const all = Object.keys(DAYS).sort(); if(!all.length) return;
  for(let d = all[0]; d <= S.last; d = addDays(d, 1)) day(d);
  const ks = Object.keys(DAYS).sort();
  ks.forEach((d, i) => { const w = ks.slice(Math.max(0, i - 6), i + 1).map(k => DAYS[k]);
    const r = DAYS[d]; r.inv7 = w.reduce((a,y) => a + y.inv, 0); r.lp7 = w.reduce((a,y) => a + y.lp, 0); r.lc7 = w.reduce((a,y) => a + y.lc, 0) });
}

const perDe = k => PERIODOS.find(p => p[0] === k);
function sum(rows){ return rows.reduce((a,x) => ({inv: a.inv + x.inv, lp: a.lp + x.lp, lc: a.lc + x.lc}), {inv:0, lp:0, lc:0}) }
// últimos 7 días con datos de pauta (para la tarjeta del Resumen)
const ultimo = () => DAYS[S.last] || null;


const plain = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fP0 = v => isFinite(v) ? Math.round(v * 100) + ' %' : '—';
function isAgg(list){ const t = list.reduce((a,x) => ({impr: a.impr + x.impr, elig: a.elig + x.elig, rank: a.rank + x.rank, budget: a.budget + x.budget, top: a.top + x.top}), {impr:0, elig:0, rank:0, budget:0, top:0});
  return t.elig ? {is: t.impr / t.elig, rank: t.rank / t.elig, budget: t.budget / t.elig, top: t.top / t.elig} : null }
return { GOAL, WARN, OPT_DATE, EVENTOS, PERIODOS, PER_DEF, DAYS, S, fN, fN1, div, fP0, est, tcls, bcls, plain, isAgg, sum, perDe, ultimo, cargar, cargarExtra };
})();

// Carga las partes pedidas: CORPAS.cargar('pauta'), CORPAS.cargar('sem'), CORPAS.cargar('sem', 'extra') o varias a la vez
function cargar(...partes){ return Promise.all(partes.map(p => p === 'pauta' ? pauta.cargar() : p === 'sem' ? sem.cargar() : sem.cargarExtra())) }
return { util, pauta, sem, cargar };
})();
