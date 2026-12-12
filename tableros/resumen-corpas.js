/* Resumen de Corpas: dibuja lo importante de Pauta y del seguimiento de Search Medicina. Todo el cálculo está en datos-corpas.js. */
const { fCOP, fN, fP, div, fDate, days, addDays, weekStart, todayISO, cls, bgc, difCls, esc } = CORPAS.util;
const { opt, RAW, PERIODOS, META_PER, Z, M, add, enRango, entradas, filasRango, brand, fuentes } = CORPAS.pauta;
const SEM = CORPAS.sem;
const FUENTES = ['Pauta', 'Orgánico', 'Otras fuentes'], KF = { 'Pauta': 'p', 'Orgánico': 'o', 'Otras fuentes': 'x' };
const NIVELES = ['Pregrado', 'Posgrado', 'Educación Continuada'];
let QUICK = 'mes';
const CH = {};
const $ = id => document.getElementById(id);
const fail = msg => { $('ld-msg').textContent = msg };
CORPAS.cargar('pauta', 'sem').then(() => { prepare(); $('loading').style.display = 'none' }).catch(e => fail(e.message));

function prepare(){
  const t = new Date().toLocaleString('es-CO', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  $('last-upd').textContent = '';
  $('last-upd-side').textContent = t;
  const q = [['mes', 'Este mes'], ['30', 'Últimos 30 días'], ['sem', 'Esta semana']];
  $('quick').innerHTML = q.map(([k, l]) => `<button class="qbtn" data-q="${k}" onclick="setQuick('${k}')">${l}</button>`).join('');
  const qs = new URLSearchParams(location.search);
  if(qs.get('desde') && qs.get('hasta')){ $('f-desde').value = qs.get('desde'); $('f-hasta').value = qs.get('hasta'); QUICK = '';
    if(qs.get('nivel')) $('f-nivel').value = qs.get('nivel'); render() }
  else setQuick('mes');
}
function setQuick(k){
  const hoy = todayISO(); let a, b = hoy;
  if(k === '30') a = addDays(hoy, -29); else if(k === 'mes') a = hoy.slice(0, 8) + '01'; else a = weekStart(hoy);
  $('f-desde').value = a; $('f-hasta').value = b; QUICK = k; render() }
function onDate(){ QUICK = ''; render() }
function resetFilters(){ $('f-nivel').value = ''; setQuick('mes') }
const F = () => ({ desde: $('f-desde').value, hasta: $('f-hasta').value, niv: $('f-nivel').value, grp: '', medio: '', prog: '', per: '' });

function bar(p, lbl){ if(p === null) return '';
  return `<div class="kpi-bwrap"><div class="kpi-brow"><span>${lbl}</span><span class="${cls(p)}">${fP(p)}</span></div><div class="kpi-bar"><div class="kpi-bfill ${bgc(p)}" style="width:${Math.min(p*100,100)}%"></div></div></div>` }
const sumar = f => M(entradas(f).reduce((a, e) => add(a, e), Z()));
// branding, eventos y programática: va aparte de los costos del embudo, pero cuenta en la inversión total, igual que en Pauta.
// La programática de Basis (impresiones, clics) no entra en ningún KPI ni en el embudo.
const marca = f => brand(f).tot;

function render(){
  const f = F(); if(!f.desde || !f.hasta) return;
  document.querySelectorAll('.qbtn[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === QUICK));
  opt.metaTotal = false;   // las metas se toman proporcionales a los días elegidos
  const T = sumar(f), B = marca(f);
  $('rango-note').textContent = `${fDate(f.desde)} – ${fDate(f.hasta)} ${f.hasta.slice(0,4)} · ${days(f.desde, f.hasta)} días`;
  const qs = new URLSearchParams({ desde: f.desde, hasta: f.hasta, meta: 'rango' }); if(f.niv) qs.set('nivel', f.niv);
  $('ver-pauta').href = 'tablero-corpas.html?' + qs;
  document.querySelectorAll('[data-pg="p"]').forEach(a => a.href = 'tablero-corpas.html?' + qs);
  const FU = fuentes(f);
  renderFuentes(FU); renderKPIs(T, B); renderFunnel(T); renderSeguimiento(); renderNivel(f, FU, B); renderMes(FU, f); renderPeriodos(f);
}
function renderFuentes({ T }){
  const tl = FUENTES.reduce((a, k) => a + T[k].lc, 0), tm = FUENTES.reduce((a, k) => a + T[k].mat, 0);
  const barra = (key, tot) => '<div class="stack fu">' + FUENTES.map(k => `<i class="${KF[k]}" style="width:${tot ? T[k][key] / tot * 100 : 0}%" title="${k}: ${fN(T[k][key]) === '—' ? 0 : fN(T[k][key])}"></i>`).join('') + '</div>';
  const fila = (k, v, pc) => `<div class="fu-row"><span class="sq ${KF[k]}"></span>${k}<b>${fN(v) === '—' ? 0 : fN(v)}</b><span class="pc">${fP(pc)}</span></div>`;
  const card = (tit, tot, key) => `<div class="card fu-card"><div class="stat-l">${tit}</div><div class="stat-n">${fN(tot)}</div>${barra(key, tot)}${FUENTES.map(k => fila(k, T[k][key], div(T[k][key], tot))).join('')}</div>`;
  const conv = `<div class="card fu-card"><div class="stat-l">Conversión lead → matrícula</div><div class="stat-n">${fP(div(tm, tl))}</div><div class="stack fu" style="visibility:hidden"></div>` +
    FUENTES.map(k => `<div class="fu-row"><span class="sq ${KF[k]}"></span>${k}<b>${fP(div(T[k].mat, T[k].lc))}</b></div>`).join('') + '</div>';
  $('fuente-cards').innerHTML = card('Leads CRM · todas las fuentes', tl, 'lc') + card('Matrículas · todas las fuentes', tm, 'mat') + conv;
}
function renderKPIs(T, B){
  const cplMeta = div(T.ppto, T.lm);
  const hero = (l, v, sub, extra) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}${extra || ''}</div>`;
  const st = (l, v, sub) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}</div>`;
  $('kpi-grid').innerHTML =
    '<div class="stats-hero">' + [
      hero('Inversión en pauta', fCOP(T.inv + B.inv), `conversión ${fCOP(T.inv)} · branding, eventos y programática ${fCOP(B.inv)}`, bar(div(T.inv + B.inv, T.ppto + B.ppto), 'Ejecución vs presupuesto ' + fCOP(T.ppto + B.ppto))),
      hero('Leads CRM de pauta', fN(T.lc), `<span class="${difCls(T.dif)}">${T.dif === null ? '' : (T.dif > 0 ? '+' : '') + fP(T.dif) + ' vs plataforma'}</span>`, bar(T.cumL, 'Meta ' + fN(T.lm))),
      hero('Matrículas de pauta', '<span class="ad-fill">' + fN(T.mat) + '</span>', fP(T.conv) + ' de los leads CRM de pauta', bar(T.cumM, 'Meta ' + fN(T.mm))),
    ].join('') + '</div>' +
    '<div class="stats-row">' + [
      st('CPL de pauta', fCOP(T.cplC), cplMeta ? 'CPL meta ' + fCOP(cplMeta) : ''),
      st('Costo por matrícula de pauta', fCOP(T.cpm), T.mm ? 'meta ' + fCOP(div(T.ppto, T.mm)) : ''),
      st('Pendientes de pago de pauta', fN(T.adm), fN(T.ins) + ' inscritos de pauta'),
    ].join('') + '</div>';
}
function renderFunnel(T){
  const cplMeta = div(T.ppto, T.lm), cpmMeta = div(T.ppto, T.mm);
  const steps = [['Leads CRM', T.lc, '', cplMeta], ['Oportunidades', T.pre, fP(div(T.pre, T.lc)) + ' de leads CRM', null], ['Inscritos', T.ins, fP(div(T.ins, T.pre)) + ' de oportunidades', null],
    ['Pendientes de pago', T.adm, fP(div(T.adm, T.ins)) + ' de inscritos', null], ['Matrículas', T.mat, fP(div(T.mat, T.adm)) + ' de pendientes de pago', cpmMeta]];
  const mx = Math.max(...steps.map(s => s[1]), 1);
  const costo = (v, meta) => { const c = div(T.inv, v); if(c === null) return '<span class="t-mute">—</span>';
    const k = meta ? (c <= meta ? 't-pos' : c <= meta * 1.25 ? 't-mid' : 't-neg') : '';
    return `<b class="${k}">${fCOP(c)}</b>${meta ? `<span class="t-mute">meta ${fCOP(meta)}</span>` : ''}` };
  $('funnel').innerHTML =
    '<div class="f-row f-head"><div></div><div></div><div class="f-val"><span>Volumen</span><span>Tasa vs etapa anterior</span></div><div class="f-cost"><span>Costo por etapa</span></div></div>' +
    steps.map(([l, v, c, meta], i) => `<div class="f-row"><div class="f-lbl">${l}</div>
    <div class="f-track"><div class="f-fill${i === steps.length - 1 ? ' dark' : ''}" style="width:${Math.max(v/mx*100, .4)}%"></div></div>
    <div class="f-val"><b>${fN(v)}</b><span class="t-mute">${c}</span></div><div class="f-cost">${costo(v, meta)}</div></div>`).join('');
}
// Seguimiento de CPL de Search Medicina: solo los últimos 7 días con datos de pauta; el detalle está en su página
function renderSeguimiento(){
  const L = SEM.ultimo(), sec = $('sec-seg'), lk = document.querySelector('.rail-nav a[href="#sec-seg"]');
  if(!L){ sec.style.display = 'none'; if(lk) lk.style.display = 'none'; return }
  sec.style.display = ''; if(lk) lk.style.display = '';
  const { GOAL, fN: sN, div: sDiv, tcls } = SEM, last = SEM.S.last;
  const c7 = sDiv(L.inv7, L.lc7), g7 = sDiv(L.inv7, L.lp7);
  const st = (l, v, sub) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div><div class="stat-s">${sub}</div></div>`;
  $('seg-kpis').innerHTML = '<div class="stats-row">' + [
    st('CPL CRM de los últimos 7 días', `<span class="${tcls(c7)}">${fCOP(c7)}</span>`, `objetivo ${fCOP(GOAL)} · al ${fDate(last)} · ${sN(L.lc7)} leads CRM`),
    st('CPL Google de los últimos 7 días', `<span class="${tcls(g7)}">${fCOP(g7)}</span>`, `objetivo ${fCOP(GOAL)} · al ${fDate(last)} · ${sN(L.lp7)} leads de Google`),
    st('Inversión de los últimos 7 días', fCOP(L.inv7), `campañas Search de Pregrado Medicina · al ${fDate(last)}`),
  ].join('') + '</div>';
}
function renderNivel(f, { NIV }, B){
  const cols = [['inv','Inversión','cop'],['cumI','Ejec. ppto','cum'],['lc','Leads CRM pauta','n'],['cplC','CPL pauta','cop'],['cumL','Cumpl. leads','cum'],['mat','Matrículas pauta','n'],['cpm','Costo / mat.','cop'],['cumM','Cumpl. mat.','cum'],
    ['lcNo','Leads orgánico y otras','n'],['matNo','Matrículas orgánico y otras','n']];
  const fm = (v, t) => t === 'cop' ? fCOP(v) : t === 'cum' ? (v === null ? '<span class="t-mute">—</span>' : `<span class="${cls(v)}">${fP(v)}</span>`) : fN(v);
  const niveles = f.niv ? [f.niv] : NIVELES;
  const fila = niv => { const T = sumar({ ...f, niv }), n = NIV[niv];
    T.lcNo = n ? n['Orgánico'].lc + n['Otras fuentes'].lc : 0; T.matNo = n ? n['Orgánico'].mat + n['Otras fuentes'].mat : 0; return T };
  const rows = niveles.map(n => [n, fila(n)]).filter(([, T]) => (T.inv || T.lc || T.mat || T.lcNo || T.matNo || T.ppto));
  const tot = M(rows.reduce((a, [, T]) => { add(a, T); ['lcNo', 'matNo'].forEach(k => a[k] = (a[k] || 0) + T[k]); return a }, { ...Z(), lcNo: 0, matNo: 0 }));
  // branding, eventos y programática no tienen nivel: se muestran en su fila y suman al total
  const br = B.inv || B.ppto ? M({ ...Z(), inv: B.inv, ppto: B.ppto, lcNo: 0, matNo: 0 }) : null;
  if(br){ tot.inv += B.inv; tot.ppto += B.ppto; tot.cumI = div(tot.inv, tot.ppto) }
  $('nivel-head').innerHTML = '<tr><th>Nivel</th>' + cols.map(c => `<th class="r">${c[1]}</th>`).join('') + '</tr>';
  const tr = (n, T, total, solo) => `<tr${total ? ' class="tr-total"' : ''}><td>${esc(n)}</td>` + cols.map(([k, , t]) => `<td class="r">${solo && !['inv', 'cumI'].includes(k) ? '' : fm(T[k], t)}</td>`).join('') + '</tr>';
  $('nivel-body').innerHTML = rows.map(([n, T]) => tr(n, T)).join('') + (br ? tr('Branding, eventos y programática', br, false, true) : '') + ((rows.length + (br ? 1 : 0)) > 1 ? tr('Total', tot, true) : '');
}
const mk = (id, cfg) => { if(CH[id]) CH[id].destroy(); CH[id] = new Chart($(id), cfg) };
const MES_N = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function renderMes({ MES }, f){
  const ks = Object.keys(MES).sort(), C = ADC.c;
  const col = { 'Pauta': C.sumi, 'Orgánico': C.organico, 'Otras fuentes': C.borde };
  const base = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } } };
  const lab = k => MES_N[+k.slice(5, 7)] + ' ' + k.slice(2, 4);
  const apilada = (key, id) => mk(id, { type: 'bar', data: { labels: ks.map(lab), datasets: FUENTES.map(k => ({ label: k, data: ks.map(m => MES[m][k][key]), backgroundColor: col[k], stack: 's', maxBarThickness: 36 })) },
    options: { ...base, plugins: { ...base.plugins, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fN(c.raw) } } },
      scales: { x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } }, y: { stacked: true, beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 5 } } } } });
  apilada('lc', 'chart-fu-l'); apilada('mat', 'chart-fu-m');
  const inv = {}, bra = {}; filasRango(f).forEach(r => { const m = r.d.slice(0, 7); inv[m] = (inv[m] || 0) + r.inv });
  brand(f).rows.forEach(r => { const m = r.d.slice(0, 7); bra[m] = (bra[m] || 0) + r.inv });
  const km = [...new Set([...ks, ...Object.keys(inv), ...Object.keys(bra)])].sort();
  mk('chart-inv-m', { type: 'bar', data: { labels: km.map(lab), datasets: [
      { label: 'Conversión', data: km.map(k => Math.round(inv[k] || 0)), backgroundColor: C.sec, stack: 'i', maxBarThickness: 36 },
      { label: 'Branding, eventos y programática', data: km.map(k => Math.round(bra[k] || 0)), backgroundColor: C.borde, stack: 'i', maxBarThickness: 36 }] },
    options: { ...base, plugins: { ...base.plugins, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fCOP(c.raw) } } },
      scales: { x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } }, y: { stacked: true, beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 5, callback: v => '$' + (v / 1e6).toLocaleString('es-CO') + 'M' } } } } });
}

// ═════ Ejecución de metas y comparación de periodos (el periodo solo se usa para las metas; las fechas del filtro no aplican) ═════
const METRICAS = [['inv', 'Consumo'], ['lc', 'Leads'], ['adm', 'Pendientes de pago'], ['mat', 'Matrículas']];
const SOLO_PAUTA = m => m === 'inv' || m === 'adm';   // inversión y pendientes de pago solo existen para pauta
const EJ = { ej: { m: 'lc', v: 'sem', fu: { 'Pauta': true, 'Orgánico': true, 'Otras fuentes': true } }, cmp: { m: 'lc', v: 'sem', fu: { 'Pauta': true, 'Orgánico': true, 'Otras fuentes': true } } };
let SER = null;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const semanasDe = key => { const [ini, fin] = PERIODOS[key]; const out = []; let ws = weekStart(ini); while(ws <= fin){ out.push(ws); ws = addDays(ws, 7) } return out };
// valores semanales de un periodo: inversión y pendientes de pago (pauta) y leads y matrículas por fuente (CRM)
function serie(key, niv){
  const [ini, fin] = PERIODOS[key], ws = semanasDe(key), n = ws.length, z = () => Array(n).fill(0);
  const S = { key, ws, inv: z(), adm: z(), lc: Object.fromEntries(FUENTES.map(k => [k, z()])), mat: Object.fromEntries(FUENTES.map(k => [k, z()])) };
  const idx = d => Math.round((Date.parse(weekStart(d)) - Date.parse(ws[0])) / 6048e5);
  RAW.forEach(r => { if(r.d < ini || r.d > fin || (niv && r.niv !== niv)) return; const i = idx(r.d); S.inv[i] += r.inv; S.adm[i] += r.adm });
  CORPAS.pauta.FUE.forEach(r => { if(r.d < ini || r.d > fin || (niv && r.niv !== niv)) return; const i = idx(r.d); S.lc[r.fu][i] += r.lc; S.mat[r.fu][i] += r.mat });
  return S;
}
function renderPeriodos(f){
  const keys = Object.keys(PERIODOS).sort(), prev = keys[keys.indexOf(META_PER) - 1];
  const cur = serie(META_PER, f.niv), ant = prev ? serie(prev, f.niv) : null;
  // meta de pauta de cada semana: proporcional a los días de la semana que caen dentro de cada meta del periodo
  const [ini, fin] = PERIODOS[META_PER]; opt.metaTotal = false;
  const meta = cur.ws.map(w => { const a = w < ini ? ini : w, b = addDays(w, 6) > fin ? fin : addDays(w, 6); const T = sumar({ ...f, desde: a, hasta: b }); return { inv: T.ppto, lc: T.lm, mat: T.mm, adm: null } });
  SER = { cur, ant, meta, n: cur.ws.filter(w => w <= todayISO()).length };
  $('ej-tit').textContent = 'Ejecución de metas ' + META_PER;
  const lk = document.querySelector('.rail-nav a[href="#sec-cmp"]');
  if(ant){ $('cmp-tit').textContent = `Comparación de periodos ${prev} vs ${META_PER}`; $('sec-cmp').style.display = ''; if(lk) lk.style.display = '' } else { $('sec-cmp').style.display = 'none'; if(lk) lk.style.display = 'none' }
  herramientas('ej'); herramientas('cmp'); pintarEj(); if(ant) pintarCmp();
}
function herramientas(id){
  const e = EJ[id], solo = SOLO_PAUTA(e.m);
  const b = (txt, on, fn, dis) => `<button class="qbtn${on ? ' on' : ''}"${dis ? ' disabled' : ''} onclick="${fn}">${txt}</button>`;
  $(id + '-tools').innerHTML = METRICAS.map(([k, l]) => b(l, e.m === k, `setEj('${id}','m','${k}')`)).join('') + '<span class="sep"></span>' +
    b('Semanal', e.v === 'sem', `setEj('${id}','v','sem')`) + b('Acumulado', e.v === 'acu', `setEj('${id}','v','acu')`) + '<span class="sep"></span>' +
    FUENTES.map(k => b(k, e.fu[k], `setEj('${id}','fu','${k}')`, solo && k !== 'Pauta')).join('');
}
function setEj(id, tipo, val){
  const e = EJ[id];
  if(tipo === 'm'){ e.m = val; if(SOLO_PAUTA(val)) FUENTES.forEach(k => e.fu[k] = k === 'Pauta') }
  else if(tipo === 'v') e.v = val;
  else { e.fu[val] = !e.fu[val]; if(!FUENTES.some(k => e.fu[k])) e.fu[val] = true }
  herramientas(id); id === 'ej' ? pintarEj() : pintarCmp();
}
const sel = e => SOLO_PAUTA(e.m) ? ['Pauta'] : FUENTES.filter(k => e.fu[k]);
const valSem = (S, m, k, i) => SOLO_PAUTA(m) ? S[m][i] : S[m][k][i];
const acum = (a, n) => { let s = 0; return a.map((v, i) => i < n ? (s += v) : null) };
const fmtM = m => m === 'inv' ? fCOP : fN;
const BASEC = () => ({ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } } });
const COL = () => ({ 'Pauta': ADC.c.sumi, 'Orgánico': ADC.c.organico, 'Otras fuentes': ADC.c.borde });
function pintarEj(){
  const e = EJ.ej, { cur, meta, n } = SER, W = cur.ws.length, c = COL(), fm = fmtM(e.m), acu = e.v === 'acu', ks = sel(e);
  const ejec = k => { const a = cur[e.m] ? (SOLO_PAUTA(e.m) ? cur[e.m] : cur[e.m][k]) : []; return acu ? acum(a, n) : a.map((v, i) => i < n ? v : null) };
  let mt = meta.map(x => x[e.m]), tieneMeta = mt.every(v => v !== null);
  if(tieneMeta && acu) mt = (() => { let s = 0; return mt.map(v => s += v) })();
  const ds = [];
  if(tieneMeta) ds.push({ type: 'bar', label: 'Meta de pauta', data: mt.map(v => Math.round(v)), backgroundColor: css('--piedra-borde') || '#d6d3cb', stack: 'meta', maxBarThickness: 22, order: 3 });
  ks.forEach(k => ds.push({ type: 'bar', label: k, data: ejec(k), backgroundColor: c[k], stack: 'ejec', maxBarThickness: 22, order: 2 }));
  if(tieneMeta && ks.includes('Pauta')){
    const ep = ejec('Pauta'), mx = Math.max(...mt), cump = ep.map((v, i) => v === null || !mt[i] || mt[i] < mx * .1 ? null : v / mt[i] * 100);   // sin cumplimiento en las semanas de arranque, con meta casi cero
    const col = v => v === null ? '#999' : v >= 70 ? css('--est-ok-barra') : v >= 50 ? css('--est-medio-barra') : css('--est-mal-barra');
    ds.push({ type: 'line', label: 'Cumplimiento de pauta', data: cump, yAxisID: 'y2', borderColor: c.Pauta, borderWidth: 1.5, tension: .25, order: 0, pointRadius: 4, pointBackgroundColor: cump.map(col), pointBorderColor: cump.map(col) });
  }
  const sc = { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: false, font: { size: 10 } } }, y: { beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 6, callback: e.m === 'inv' ? v => '$' + (v / 1e6).toLocaleString('es-CO') + 'M' : undefined } } };
  if(ds.some(d => d.yAxisID)) sc.y2 = { position: 'right', beginAtZero: true, grid: { display: false }, border: { display: false }, ticks: { maxTicksLimit: 6, callback: v => v + '%' } };
  const b = BASEC();
  mk('chart-ej', { type: 'bar', data: { labels: cur.ws.map((w, i) => ['S' + (i + 1), fDate(w)]), datasets: ds },
    options: { ...b, plugins: { ...b.plugins, tooltip: { callbacks: { label: x => x.dataset.yAxisID ? x.dataset.label + ': ' + (x.raw === null ? '—' : x.raw.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + '%') : x.dataset.label + ': ' + (x.raw === null ? '—' : fm(x.raw)) } } }, scales: sc } });
}
function pintarCmp(){
  const e = EJ.cmp, { cur, ant, n } = SER, c = COL(), fm = fmtM(e.m), acu = e.v === 'acu', ks = sel(e), W = cur.ws.length;
  const tot = (S, len) => Array.from({ length: len }, (_, i) => ks.reduce((a, k) => a + (i < S.ws.length ? valSem(S, e.m, k, i) : 0), 0));
  const tc = tot(cur, W), ta = tot(ant, W);
  const por = (S, k) => { const a = Array.from({ length: W }, (_, i) => i < S.ws.length ? valSem(S, e.m, k, i) : 0); return a };
  const ds = [];
  const alfa = h => (h && h.length === 7 ? h + '66' : h);
  ks.forEach(k => { const a = por(ant, k); ds.push({ type: 'bar', label: `${k} ${ant.key}`, data: acu ? acum(a, W) : a, backgroundColor: alfa(c[k]), stack: 'prev', maxBarThickness: 22, order: 3 }) });
  ks.forEach(k => { const a = por(cur, k); ds.push({ type: 'bar', label: `${k} ${cur.key}`, data: acu ? acum(a, n) : a.map((v, i) => i < n ? v : null), backgroundColor: c[k], stack: 'act', maxBarThickness: 22, order: 2 }) });
  // variación acumulada del periodo actual contra el anterior (siempre acumulada, aunque las barras sean semanales)
  const cc = acum(tc, n), ca = acum(ta, W), vr = cc.map((v, i) => v === null || !ca[i] ? null : (v / ca[i] - 1) * 100);
  const col = v => v === null ? '#999' : v >= 0 ? css('--est-ok-barra') : css('--est-mal-barra');
  ds.push({ type: 'line', label: 'Variación acumulada', data: vr, yAxisID: 'y2', borderColor: c.Pauta, borderWidth: 1.5, tension: .25, order: 0, pointRadius: 4, pointBackgroundColor: vr.map(col), pointBorderColor: vr.map(col) });
  const b = BASEC();
  mk('chart-cmp', { type: 'bar', data: { labels: cur.ws.map((w, i) => ['S' + (i + 1), fDate(w), ant.ws[i] ? fDate(ant.ws[i]) : '']), datasets: ds },
    options: { ...b, plugins: { ...b.plugins, tooltip: { callbacks: { label: x => x.dataset.yAxisID ? x.dataset.label + ': ' + (x.raw === null ? '—' : (x.raw >= 0 ? '+' : '') + x.raw.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + '%') : x.dataset.label + ': ' + (x.raw === null ? '—' : fm(x.raw)) } } },
      scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: false, font: { size: 10 } } }, y: { beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 6, callback: e.m === 'inv' ? v => '$' + (v / 1e6).toLocaleString('es-CO') + 'M' : undefined } },
        y2: { position: 'right', grid: { display: false }, border: { display: false }, ticks: { maxTicksLimit: 6, callback: v => v + '%' } } } } });
}
