/* Tablero de pauta de Corpas: filtros y render. La lectura y los cálculos están en datos-corpas.js; la capa visual, en assets/ds. */

const { MESES, fCOP, fN, fP, div, fDate, days, addDays, weekStart, norm, esc, todayISO, cls, bgc, difCls } = CORPAS.util;
const { META_PER, opt, NIVELES, CANALES, RAW, PERIODOS, CANAL_LBL, GEN_ORDER, SIN_PROG, FUENTES, LCM, D, Z, NUM, add, M, share, enRango, pasa, entradas, filasRango, groupRows, brand, fuentes, basis } = CORPAS.pauta;
let SORT = {col: 'inv', dir: -1}, OPEN = {}, CHART = null, CHART_INV = null, CHART_MAT = null, CHART_FU = null, QUICK = '', EVO = 'mes', FU_NIV = {}, PREVIEWS = {};

const fail = msg => { document.getElementById('ld-msg').textContent = msg };
CORPAS.cargar('pauta').then(() => { prepare(); document.getElementById('loading').style.display = 'none' }).catch(e => fail(e.message));
function prepare(){
  const t = new Date().toLocaleString('es-CO', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  document.getElementById('last-upd').textContent = 'Datos cargados: ' + t;
  document.getElementById('last-upd-side').textContent = t;
  fill('f-medio', CANALES.filter(c => RAW.some(r => r.medio === c)), document.getElementById('f-medio').value);
  const q = [['sem','Esta semana'],['semAnt','Semana pasada'],['mes','Este mes']];
  document.getElementById('quick').innerHTML = q.map(([k,l]) => `<button class="qbtn" data-q="${k}" onclick="setQuick('${k}')">${l}</button>`).join('')
    + `<span class="f-sep"></span><button class="qbtn" data-mt onclick="toggleMetaTotal()" title="Meta total del periodo ${META_PER}; las fechas no cambian">Meta ${META_PER}</button>`;
  // desde el Resumen llegan las fechas, el nivel y el tipo de meta por la URL
  const qs = new URLSearchParams(location.search);
  if(qs.get('desde') && qs.get('hasta')){ document.getElementById('f-desde').value = qs.get('desde'); document.getElementById('f-hasta').value = qs.get('hasta'); QUICK = '';
    if(qs.get('nivel')) document.getElementById('f-nivel').value = qs.get('nivel'); if(qs.get('meta') === 'rango') opt.metaTotal = false }
  // con fechas libres (QUICK vacío) se respetan las que ya estén puestas
  if(!QUICK && document.getElementById('f-desde').value && document.getElementById('f-hasta').value){ cascade(); render() }
  else setQuick(QUICK || 'mes');
}

// ── Filtros ──────────────────────────────────────────────────────────────────
function fill(id, opts, sel, labelFn){ const el = document.getElementById(id), first = el.options[0].outerHTML;
  el.innerHTML = first + opts.map(o => `<option value="${esc(o)}"${o===sel?' selected':''}>${esc(labelFn ? labelFn(o) : o)}</option>`).join('');
  if(sel && !opts.includes(sel)) el.value = '' }
function setQuick(k){
  const hoy = todayISO(); let a, b = hoy;
  if(k === 'sem'){ a = weekStart(hoy) }
  else if(k === 'semAnt'){ a = addDays(weekStart(hoy), -7); b = addDays(a, 6) }
  else if(k === 'mes'){ a = hoy.slice(0,8) + '01' }
  else { const p = PERIODOS[k.slice(1)]; a = p[0]; b = p[1] < hoy ? p[1] : hoy }
  document.getElementById('f-desde').value = a; document.getElementById('f-hasta').value = b;
  QUICK = k; cascade(); render() }
function toggleMetaTotal(){ opt.metaTotal = !opt.metaTotal; render() }
function onDate(){ QUICK = ''; cascade(); render() }
function onSel(){ cascade(); render() }
function F(){ const g = id => document.getElementById(id).value;
  return { desde: g('f-desde'), hasta: g('f-hasta'), niv: g('f-nivel'), grp: g('f-grupo'), medio: g('f-medio'), prog: g('f-programa'),
    per: '' } }
// La pauta no trae periodo: siempre por fechas. El CRM, con periodo elegido, por su columna Periodo.
function cascade(){
  const f = F(), base = RAW.filter(r => pasa(r, f));
  fill('f-grupo', [...new Set(base.map(r => r.grp))].sort((a, b) => (GEN_ORDER.indexOf(a) - GEN_ORDER.indexOf(b)) || a.localeCompare(b)), f.grp);
  const b2 = base.filter(r => !f.grp || r.grp === f.grp);
  fill('f-programa', [...new Set(b2.filter(r => !r.gen).map(r => r.pk))].sort((x, y) => D(x).localeCompare(D(y))), f.prog, D);
}
function resetFilters(){ ['f-nivel','f-grupo','f-medio','f-programa'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('q').value = ''; QUICK = 'mes'; prepare() }

// ── Render ───────────────────────────────────────────────────────────────────
let ENT = [];
function render(){
  const f = F(); if(!f.desde || !f.hasta) return;
  document.querySelectorAll('.qbtn[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === QUICK));
  document.querySelectorAll('.qbtn[data-mt]').forEach(b => b.classList.toggle('on', opt.metaTotal));
  ENT = entradas(f);
  const T = M(ENT.reduce((a, e) => add(a, e), Z()));
  document.getElementById('rango-note').textContent = `${fDate(f.desde)} – ${fDate(f.hasta)} ${f.hasta.slice(0,4)} · ${days(f.desde, f.hasta)} días`;
  const gen = RAW.filter(r => r.gen && pasa(r, f)).reduce((a, r) => a + r.inv, 0);
  document.getElementById('gen-note').textContent = gen ? `Campañas generales: ${fCOP(gen)}, en su propio grupo; los leads CRM quedan en el programa que pidió cada lead` : '';
  // branding, eventos y programática no tienen nivel: solo se suman en la vista de todos los niveles
  const B = renderBrand(f);
  renderBasis(f);
  renderKPIs(T, B); renderMedios(f); renderFunnel(T); renderFuentes(f); renderNivel(); renderMedio(f); renderSemana(f); renderEmbudoProg(); renderDetalle();
}
function bar(p, lbl){ if(p === null) return '';
  return `<div class="kpi-bwrap"><div class="kpi-brow"><span>${lbl}</span><span class="${cls(p)}">${fP(p)}</span></div><div class="kpi-bar"><div class="kpi-bfill ${bgc(p)}" style="width:${Math.min(p*100,100)}%"></div></div></div>` }
function renderKPIs(T, B){
  const cplMeta = div(T.ppto, T.lm);
  const hero = (l, v, sub, extra) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}${extra || ''}</div>`;
  const st = (l, v, sub) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}</div>`;
  document.getElementById('kpi-grid').innerHTML =
    '<div class="stats-hero">' + [
      hero('Inversión total', fCOP(T.inv + B.inv), `conversión ${fCOP(T.inv)} · branding y eventos ${fCOP(B.inv)}`, bar(div(T.inv + B.inv, T.ppto + B.ppto), (opt.metaTotal ? 'Ejecución vs presupuesto del periodo ' : 'Ejecución vs presupuesto proporcional al rango ') + fCOP(T.ppto + B.ppto))),
      hero('Leads CRM', fN(T.lc), `<span class="${difCls(T.dif)}">${T.dif === null ? '' : (T.dif > 0 ? '+' : '') + fP(T.dif) + ' vs plataforma'}</span>`, bar(T.cumL, 'Meta ' + fN(T.lm))),
      hero('Matriculados', '<span class="ad-fill">' + fN(T.mat) + '</span>', fP(T.conv) + ' de los leads CRM', bar(T.cumM, 'Meta ' + fN(T.mm))),
    ].join('') + '</div>' +
    '<div class="stats-row">' + [
      st('Leads plataforma', fN(T.lp), 'CPL plataforma ' + fCOP(T.cplP)),
      st('CPL CRM', fCOP(T.cplC), cplMeta ? 'CPL meta ' + fCOP(cplMeta) : ''),
      st('Oportunidades (deals)', fN(T.pre), fP(div(T.pre, T.lc)) + ' de los leads CRM'),
      st('Pendientes de pago', fN(T.adm), fN(T.ins) + ' inscritos'),
      st('Costo por matrícula', fCOP(T.cpm), T.mm ? 'meta ' + fCOP(div(T.ppto, T.mm)) : ''),
      st('Costo por matrícula total', fCOP(div(T.inv + B.inv, T.mat)), 'incluye branding y eventos'),
      st(opt.metaTotal ? 'Meta de matrículas del periodo' : 'Meta de matrículas del rango', fN(T.mm), opt.metaTotal ? 'meta completa del periodo' : 'proporcional a los días elegidos'),
    ].join('') + '</div>';
}
// Tarjetas por medio del resumen: mismas filas y reglas que la tabla "Por nivel y medio"
const MEDIO_CARD = [['Facebook','Meta','var(--s-meta)'],['TikTok','TikTok','var(--s-tiktok)'],['Google','Google','var(--s-google)'],['Programática','Programática','var(--s-prog)']];
function renderMedios(f){
  const g = groupRows(filasRango(f), r => r.medio);
  const cards = MEDIO_CARD.filter(([k]) => !f.medio || f.medio === k || (g[k] && NUM.some(x => g[k][x])));
  const row = (l, v, sub) => `<div class="med-row"><span>${l}</span><b>${v}${sub ? `<i>${sub}</i>` : ''}</b></div>`;
  document.getElementById('med-grid').innerHTML = cards.map(([k, lbl, col]) => {
    const e = M(g[k] || Z());
    return `<div class="card med-card"><div class="med-head"><span class="med-dot" style="background:${col}"></span>${lbl}</div>
      <div class="med-inv">${fCOP(e.inv)}</div><div class="kpi-sub">inversión${T_SHARE(e.inv, g)}</div>
      ${row('Leads plataforma', fN(e.lp), 'CPL ' + fCOP(e.cplP))}
      ${row('Leads CRM', fN(e.lc), 'CPL ' + fCOP(e.cplC))}
      ${row('Oportunidades', fN(e.pre), fP(div(e.pre, e.lc)) + ' de leads')}
      ${row('Pend. pago', fN(e.adm), fN(e.ins) + ' inscritos')}
      ${row('Matriculados', fN(e.mat), fP(div(e.mat, e.adm)) + ' de pend. pago')}
      ${row('Lead → mat.', fP(e.conv))}</div>` }).join('') }
const T_SHARE = (inv, g) => { const t = Object.values(g).reduce((a, x) => a + x.inv, 0); return t ? ' · ' + fP(inv / t) + ' del total' : '' };
function renderFunnel(T){
  // costo por etapa = inversión del rango / volumen de la etapa; se colorea contra el costo meta cuando existe
  const cplMeta = div(T.ppto, T.lm), cpmMeta = div(T.ppto, T.mm);
  const steps = [['Leads plataforma', T.lp, '', null], ['Leads CRM', T.lc, T.lp ? fP(div(T.lc, T.lp)) + ' de plataforma' : '', cplMeta],
    ['Oportunidades (deals)', T.pre, fP(div(T.pre, T.lc)) + ' de leads CRM', null], ['Inscritos', T.ins, fP(div(T.ins, T.pre)) + ' de oportunidades', null],
    ['Pendientes de pago', T.adm, fP(div(T.adm, T.ins)) + ' de inscritos', null], ['Matriculados', T.mat, fP(div(T.mat, T.adm)) + ' de pendientes de pago', cpmMeta]];
  const mx = Math.max(...steps.map(s => s[1]), 1);
  const costo = (v, meta) => { const c = div(T.inv, v); if(c === null) return '<span class="t-mute">—</span>';
    const k = meta ? (c <= meta ? 't-pos' : c <= meta * 1.25 ? 't-mid' : 't-neg') : '';
    return `<b class="${k}">${fCOP(c)}</b>${meta ? `<span class="t-mute">meta ${fCOP(meta)}</span>` : ''}` };
  document.getElementById('funnel').innerHTML =
    '<div class="f-row f-head"><div></div><div></div><div class="f-val"><span>Volumen</span><span>Tasa vs etapa anterior</span></div><div class="f-cost"><span>Costo por etapa</span></div></div>' +
    steps.map(([l, v, c, meta], i) => `<div class="f-row"><div class="f-lbl">${l}</div>
    <div class="f-track"><div class="f-fill${i === steps.length - 1 ? ' dark' : ''}" style="width:${Math.max(v/mx*100, .4)}%"></div></div>
    <div class="f-val"><b>${fN(v)}</b><span class="t-mute">${c}</span></div><div class="f-cost">${costo(v, meta)}</div></div>`).join('');
}
function renderNivel(){
  const card = (niv, tag) => { const e = M(ENT.filter(x => x.niv === niv).reduce((a, x) => add(a, x), Z()));
    const it = (l, v, c) => `<div><div class="nm-label">${l}</div><div class="nm-value ${c||''}">${v}</div></div>`;
    return `<div class="card nivel-card"><span class="nivel-tag ${tag}">${niv}</span><div class="nm-grid">
      ${it('Inversión', fCOP(e.inv))}${it('Leads plataforma', fN(e.lp))}${it('Leads CRM', fN(e.lc))}${it('CRM vs plat.', e.dif === null ? '—' : (e.dif > 0 ? '+' : '') + fP(e.dif), difCls(e.dif))}
      ${it('CPL CRM', fCOP(e.cplC))}${it('Costo / oportunidad', fCOP(e.cpp))}${it('Costo / pend. de pago', fCOP(e.cpa))}${it('Costo / matrícula', fCOP(e.cpm))}
      ${it('Oportunidades', fN(e.pre))}${it('Inscritos', fN(e.ins))}${it('Pend. de pago', fN(e.adm))}${it('Matriculados', fN(e.mat))}
      ${it('Meta leads', fN(e.lm))}${it('Cumpl. leads', fP(e.cumL), cls(e.cumL))}${it('Meta matrículas', fN(e.mm))}${it('Cumpl. matrículas', fP(e.cumM), cls(e.cumM))}
      ${it('Presupuesto', fCOP(e.ppto))}${it('Ejecución', fP(e.cumI), cls(e.cumI))}${it('Lead → matrícula', fP(e.conv))}
    </div>${fuentesNivel(niv)}</div>` };
  document.getElementById('nivel-grid').innerHTML = card('Pregrado', 'tag-pre') + card('Posgrado', 'tag-pos') + card('Educación Continuada', 'tag-ec');
}
const COLS_BASE = [['inv','Inversión','cop'],['lp','Leads plat.','n'],['lc','Leads CRM','n'],['dif','CRM vs plat.','dif'],['cplP','CPL plat.','cop'],['cplC','CPL CRM','cop'],
  ['pre','Oportun.','n'],['adm','Pend. pago','n'],['mat','Matric.','n'],['cpm','Costo / mat.','cop'],['conv','Lead → mat.','pct']];
const COLS_META = [['lm','Meta leads','n',1],['cumL','Cumpl. leads','cum'],['mm','Meta mat.','n'],['cumM','Cumpl. mat.','cum'],['ppto','Presupuesto','cop',1],['cumI','Ejecución','cum']];
function cell(e, [k, , t, grp]){ const v = e[k], g = grp ? ' grp' : '';
  if(t === 'cop') return `<td class="r${g}">${fCOP(v)}</td>`;
  if(t === 'n') return `<td class="r${g}">${fN(v)}</td>`;
  if(t === 'pct') return `<td class="r${g}">${fP(v)}</td>`;
  if(t === 'dif') return `<td class="r${g} ${difCls(v)}">${v === null ? '—' : (v > 0 ? '+' : '') + fP(v)}</td>`;
  if(t === 'cum') return `<td class="r${g} ${cls(v)}">${fP(v)}</td>` }
function head(first, cols, sortable){ return '<tr><th>' + first + '</th>' + cols.map(c => {
  const act = SORT.col === c[0]; return `<th class="r${c[3] ? ' grp' : ''}${sortable ? ' sortable' : ''}${sortable && act ? ' sort-act' : ''}"${sortable ? ` onclick="sortBy('${c[0]}')"` : ''}>${c[1]}${sortable && act ? (SORT.dir > 0 ? ' ↑' : ' ↓') : ''}</th>` }).join('') + '</tr>' }
let MEDIO_VISTA = 'niv';
function setMedioVista(k){ MEDIO_VISTA = k; document.querySelectorAll('[data-mv]').forEach(b => b.classList.toggle('on', b.dataset.mv === k)); renderMedio(F()) }
function renderMedio(f){
  const rows = filasRango(f);
  const lbl = {Facebook:'Meta (Facebook e Instagram)', Google:'Google Ads', TikTok:'TikTok', 'Programática':'Programática', Otro:'Otro (CRM)'};
  const orden = (a, b) => (CANALES.indexOf(a) + 1 || 9) - (CANALES.indexOf(b) + 1 || 9);
  const conDatos = g => k => g[k].inv || g[k].lp || g[k].lc || g[k].pre;
  const cols = COLS_BASE.slice(); cols.splice(cols.findIndex(c => c[0] === 'cpm'), 0, ['cpp','Costo / oport.','cop']);
  const porNivel = MEDIO_VISTA === 'niv';
  document.getElementById('medio-head').innerHTML = head(porNivel ? 'Nivel / medio' : 'Medio', cols, false);
  const fila = (cl, lab, e) => `<tr${cl ? ` class="${cl}"` : ''}><td>${lab}</td>` + cols.map(c => cell(M(e), c)).join('') + '</tr>';
  const medios = (rs, cl) => { const g = groupRows(rs, r => r.medio); return Object.keys(g).filter(conDatos(g)).sort(orden).map(k => fila(cl, lbl[k] || esc(k), g[k])).join('') };
  let h = '';
  if(porNivel){
    // cada nivel con su subtotal y debajo sus medios
    const nv = groupRows(rows, r => r.niv);
    NIVELES.filter(n => nv[n]).forEach(n => { h += fila('lv1', esc(n), nv[n]) + medios(rows.filter(r => r.niv === n), 'lv3') });
  } else h = medios(rows, '');
  document.getElementById('medio-body').innerHTML = h + fila('tr-total', 'Total', rows.reduce((a, r) => add(a, r), Z()));
}
let OPEN_EVO = {};
function togEvo(k){ OPEN_EVO[k] = !OPEN_EVO[k]; renderSemana(F()) }
function setEvo(k){ EVO = k; document.querySelectorAll('[data-ev]').forEach(b => b.classList.toggle('on', b.dataset.ev === k)); renderSemana(F()) }
function renderSemana(f){
  // con periodo elegido: pauta del rango y CRM del periodo, cada fila en su fecha
  const mes = EVO === 'mes', rows = filasRango(f), g = groupRows(rows, r => mes ? r.d.slice(0,7) : weekStart(r.d)), ks = Object.keys(g).sort();
  document.getElementById('semana-note').textContent = f.prog ? 'con filtro de programa la inversión es solo la directa' : (mes ? 'por mes calendario · cada etapa del CRM por su propia fecha' : 'semanas de lunes a domingo · cada etapa del CRM por su propia fecha');
  const lab = k => mes ? MESES[+k.slice(5,7)].replace(/^./, c => c.toUpperCase()) + ' ' + k.slice(0,4) : `${fDate(k)} – ${fDate(addDays(k, 6))}`;
  document.getElementById('sem-head').innerHTML = head(mes ? 'Mes' : 'Semana', COLS_BASE, false);
  const T = M(ks.reduce((a, k) => add(a, g[k]), Z()));
  const lblM = {Facebook:'Meta', Google:'Google', TikTok:'TikTok', 'Programática':'Programática'};
  const ordM = (a, b) => (CANALES.indexOf(a) + 1 || 9) - (CANALES.indexOf(b) + 1 || 9);
  // el chip abre una fila por medio con las mismas columnas
  const subM = k => { const gm = groupRows(rows.filter(r => (mes ? r.d.slice(0,7) : weekStart(r.d)) === k), r => r.medio);
    return Object.keys(gm).filter(m => NUM.some(x => gm[m][x])).sort(ordM).map(m => '<tr class="lv3"><td>' + (lblM[m] || esc(m)) + '</td>' +
      COLS_BASE.map(c => cell(M(gm[m]), c)).join('') + '</tr>').join('') };
  document.getElementById('sem-body').innerHTML = ks.slice().reverse().map(k => { const open = !!OPEN_EVO[k];
    return `<tr><td><span class="nv-chip${open ? ' open' : ''}" onclick="togEvo('${k}')"><span class="car">▶</span>${lab(k)}</span></td>` + COLS_BASE.map(c => cell(M(g[k]), c)).join('') + '</tr>' + (open ? subM(k) : '') }).join('') +
    '<tr class="tr-total"><td>Total</td>' + COLS_BASE.map(c => cell(T, c)).join('') + '</tr>';
  const C = ADC.c, labels = ks.map(k => mes ? lab(k) : fDate(k));
  const base = { responsive:true, maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
    scales:{ x:{grid:{display:false}, ticks:{maxRotation:0, autoSkip:true}}, y:{beginAtZero:true, border:{display:false}, ticks:{maxTicksLimit:5}} } };
  const pr = ks.length < 4 ? 4 : 0;
  if(CHART_INV) CHART_INV.destroy(); if(CHART) CHART.destroy(); if(CHART_MAT) CHART_MAT.destroy();
  CHART_INV = new Chart(document.getElementById('chart-inv'), { type:'bar', data:{ labels, datasets:[ { label:'Inversión', data: ks.map(k => Math.round(g[k].inv)), backgroundColor:C.sec, maxBarThickness:28 } ] },
    options:{ ...base, plugins:{ legend:{display:false}, tooltip:{callbacks:{label: c => 'Inversión: ' + fCOP(c.raw)}} },
      scales:{ ...base.scales, y:{...base.scales.y, ticks:{maxTicksLimit:5, callback: v => '$' + (v/1e6).toLocaleString('es-CO') + 'M'}} } } });
  CHART = new Chart(document.getElementById('chart-sem'), { type:'line', data:{ labels, datasets:[
    { label:'Leads plataforma', data: ks.map(k => g[k].lp), borderColor:C.organico, backgroundColor:C.organico, tension:.25, pointRadius:pr },
    { label:'Leads CRM', data: ks.map(k => g[k].lc), borderColor:C.sumi, backgroundColor:C.sumi, tension:.25, pointRadius:pr } ] },
    options:{ ...base, plugins:{ legend:{position:'bottom'}, tooltip:{callbacks:{label: c => c.dataset.label + ': ' + fN(c.raw)}} } } });
  CHART_MAT = new Chart(document.getElementById('chart-mat'), { type:'line', data:{ labels, datasets:[
    { label:'Oportunidades', data: ks.map(k => g[k].pre), borderColor:C.meta, backgroundColor:C.meta, tension:.25, pointRadius:pr },
    { label:'Matriculados', data: ks.map(k => g[k].mat), borderColor:C.tiktok, backgroundColor:C.tiktok, borderDash:[5,3], tension:.25, pointRadius:pr } ] },
    options:{ ...base, plugins:{ legend:{position:'bottom'}, tooltip:{callbacks:{label: c => c.dataset.label + ': ' + fN(c.raw)}} } } });
}

// ── Embudo por programa: estado del lead (Lead Status) → deals → matrícula ─
const EP_COLS = [['lc','Leads CRM'], ['lsV','Sin estado en CRM'], ['lsN','No contesta'], ['lsS','En seguimiento'], ['lsI','Interesado'], ['lsP','En inscripción'], ['lsD','Desiste'],
  ['pre','Oportunidades'], ['ins','Inscritos'], ['adm','Pend. pago'], ['mat','Matriculados']];
function renderEmbudoProg(){
  document.getElementById('ep-head').innerHTML = '<tr><th>Nivel / programa</th>' + EP_COLS.map(c => `<th class="r">${c[1]}</th>`).join('') + '</tr>';
  const td = (e, k) => k === 'lc' ? `<td class="r">${fN(e.lc)}</td>` : `<td class="r">${fN(e[k])}${e.lc && e[k] ? ` <span class="t-mute">${fP(div(e[k], e.lc))}</span>` : ''}</td>`;
  const ents = ENT.filter(e => !e.gen && (e.lc || e.pre));
  let h = '';
  NIVELES.forEach(n => {
    const es = ents.filter(e => e.niv === n).sort((a, b) => b.lc - a.lc); if(!es.length) return;
    const t = es.reduce((a, e) => add(a, e), Z());
    h += `<tr class="lv1"><td>${esc(n)}</td>` + EP_COLS.map(c => td(t, c[0])).join('') + '</tr>';
    es.forEach(e => { h += `<tr class="lv3"><td>${esc(D(e.pk))}</td>` + EP_COLS.map(c => td(e, c[0])).join('') + '</tr>' }) });
  const T = ents.reduce((a, e) => add(a, e), Z());
  h += '<tr class="tr-total"><td>Total</td>' + EP_COLS.map(c => td(T, c[0])).join('') + '</tr>';
  document.getElementById('ep-body').innerHTML = ents.length ? h : '<tr><td colspan="12" class="t-mute" style="padding:16px;text-align:center">Sin leads en el rango</td></tr>';
}

function sortBy(col){ SORT.dir = SORT.col === col ? -SORT.dir : -1; SORT.col = col; renderDetalle() }
function sorter(a, b){ const x = a.m[SORT.col], y = b.m[SORT.col];
  if(x === null && y === null) return 0; if(x === null) return 1; if(y === null) return -1; return SORT.dir * (x - y) }
function renderDetalle(){
  const cols = COLS_BASE.filter(c => c[0] !== 'dif' && c[0] !== 'cplP');
  cols.splice(cols.findIndex(c => c[0] === 'cpm'), 0, ['cpp','Costo / oport.','cop'], ['cpa','Costo / pend. pago','cop']);
  cols.push(...COLS_META);
  const lcCols = LCM.filter(([k]) => ENT.some(e => e[k])).map(([k, l]) => [k, 'CRM ' + l, 'n']);
  cols.splice(cols.findIndex(c => c[0] === 'lc') + 1, 0, ...lcCols);
  const q = norm(document.getElementById('q').value);
  document.getElementById('det-head').innerHTML = head('Nivel / grupo / programa', cols, true);
  const ents = ENT.filter(e => !q || norm(D(e.pk) + ' ' + e.grp + ' ' + e.niv).includes(q));
  const tree = {};
  ents.forEach(e => { const c = tree[e.niv] = tree[e.niv] || {t: Z(), grps: {}}; add(c.t, e);
    const g = c.grps[e.grp] = c.grps[e.grp] || {t: Z(), progs: []}; add(g.t, e); g.progs.push(e) });
  const nvTag = n => n === 'Pregrado' ? '<span class="nv nv-pre">PRE</span>' : n === 'Posgrado' ? '<span class="nv nv-pos">POS</span>' : n === 'Educación Continuada' ? '<span class="nv nv-ec">EC</span>' : '<span class="nv nv-gen">GRAL</span>';
  let h = '';
  NIVELES.filter(n => tree[n]).map(k => ({k, v: tree[k], m: M(tree[k].t)})).forEach(({k, v, m}) => {
    const cid = 'n_' + k.replace(/\W/g, '_'), oc = q ? true : !!OPEN[cid];
    h += `<tr class="lv1" onclick="tog('${cid}')"><td><span class="tog${oc ? ' open' : ''}" id="t-${cid}">▶</span>${esc(k)}${nvTag(k)}</td>` + cols.map(c => cell(m, c)).join('') + '</tr>';
    Object.entries(v.grps).map(([gk, gv]) => ({gk, gv, m: M(gv.t)})).sort((a, b) => (GEN_ORDER.indexOf(a.gk) - GEN_ORDER.indexOf(b.gk)) || sorter(a, b)).forEach(({gk, gv, m}) => {
      const gid = cid + '__' + gk.replace(/\W/g, '_'), og = q ? true : !!OPEN[gid];
      h += `<tr class="lv2${oc ? '' : ' hidden'}" data-p="${cid}" onclick="tog('${gid}')"><td><span class="tog${og ? ' open' : ''}" id="t-${gid}">▶</span>${esc(gk)}<span class="t-mute" style="font-weight:400;margin-left:6px">${gv.progs.length}</span></td>` + cols.map(c => cell(m, c)).join('') + '</tr>';
      gv.progs.map(e => ({e, m: M(e)})).sort(sorter).forEach(({e, m}) => {
        const tag = (!e.gen && !e.inv && (e.lc || e.pre)) ? '<span class="nv nv-gen" title="leads que llegan por campañas generales u otras campañas">sin inversión directa</span>' : '';
        h += `<tr class="lv3${oc && og ? '' : ' hidden'}" data-p="${gid}" data-c="${cid}"><td>${esc(D(e.pk))}${tag}</td>` + cols.map(c => cell(m, c)).join('') + '</tr>' }) }) });
  const T = M(ents.reduce((a, e) => add(a, e), Z()));
  h += '<tr class="tr-total"><td>Total</td>' + cols.map(c => cell(T, c)).join('') + '</tr>';
  document.getElementById('det-body').innerHTML = h;
}
// ── Branding y eventos (sección aparte: fuera de los costos del embudo y de la tabla de programas) ──
function renderBrand(f){
  const { rows, medios, conLp, G, tot } = brand(f);
  const lpTd = x => conLp ? `<td class="r">${fN(x.lp)}</td><td class="r">${fCOP(div(x.inv, x.lp))}</td>` : '';
  document.getElementById('brand-head').innerHTML = '<tr><th>Campaña</th><th class="r">Inversión</th>' + medios.map(m => `<th class="r">${CANAL_LBL[m] || m}</th>`).join('') +
    (conLp ? '<th class="r">Leads plat.</th><th class="r">CPL plat.</th>' : '') + '<th class="r">% de branding y eventos</th><th class="r">Días con inversión</th><th class="r grp">Presupuesto</th><th class="r">Ejecución</th></tr>';
  const pc = v => `<td class="r ${cls(v)}">${fP(v)}</td>`;
  let h = '';
  Object.entries(G).sort((a, b) => b[1].inv - a[1].inv).forEach(([gk, g]) => {
    const ej = div(g.inv, g.ppto);
    h += `<tr class="lv1"><td>${esc(gk)}</td><td class="r">${fCOP(g.inv)}</td>` + medios.map(m => `<td class="r">${fCOP(Object.values(g.items).reduce((a, it) => a + (it.med[m] || 0), 0))}</td>`).join('') +
      lpTd(g) + `<td class="r">${fP(div(g.inv, tot.inv))}</td><td class="r"></td><td class="r grp">${fCOP(g.ppto)}</td>${pc(ej)}</tr>`;
    Object.entries(g.items).sort((a, b) => b[1].inv - a[1].inv).forEach(([nm, it]) => {
      h += `<tr class="lv3"><td>${esc(nm)}<span class="nv nv-gen">${esc(it.tipo)}</span></td><td class="r">${fCOP(it.inv)}</td>` + medios.map(m => `<td class="r">${fCOP(it.med[m])}</td>`).join('') +
        lpTd(it) + `<td class="r">${fP(div(it.inv, tot.inv))}</td><td class="r">${fN(it.dias.size)}</td><td class="r grp"></td><td class="r"></td></tr>` }) });
  h += `<tr class="tr-total"><td>Total</td><td class="r">${fCOP(tot.inv)}</td>` + medios.map(m => `<td class="r">${fCOP(rows.filter(r => r.medio === m).reduce((a, r) => a + r.inv, 0))}</td>`).join('') +
    lpTd(tot) + `<td class="r">${tot.inv ? '100%' : '—'}</td><td class="r"></td><td class="r grp">${fCOP(tot.ppto)}</td>${pc(div(tot.inv, tot.ppto))}</tr>`;
  document.getElementById('brand-body').innerHTML = Object.keys(G).length ? h : '<tr><td colspan="12" class="t-mute" style="padding:16px;text-align:center">Sin inversión en branding ni eventos en el rango</td></tr>';
  return tot;
}
// ── Pauta vs orgánico y otras fuentes (CRM de todas las fuentes) ─────────────
const FU_TAG = {'Pauta':'tag-pau', 'Orgánico':'tag-org', 'Otras fuentes':'tag-otr'};
function renderFuentes(f){
  const { T, MES, NIV } = fuentes(f); FU_NIV = NIV;
  const tl = FUENTES.reduce((a, k) => a + T[k].lc, 0), tm = FUENTES.reduce((a, k) => a + T[k].mat, 0);
  const it = (l, v, c) => `<div><div class="nm-label">${l}</div><div class="nm-value ${c||''}">${v}</div></div>`;
  document.getElementById('fuente-cards').innerHTML = FUENTES.map(k => `<div class="card nivel-card"><span class="nivel-tag ${FU_TAG[k]}">${k}</span><div class="nm-grid">
    ${it('Leads CRM', fN(T[k].lc))}${it('% de los leads', fP(div(T[k].lc, tl)))}${it('Matrículas', fN(T[k].mat))}${it('% de las matrículas', fP(div(T[k].mat, tm)))}
    ${it('Conversión', fP(div(T[k].mat, T[k].lc)))}</div></div>`).join('');
  const ks = Object.keys(MES).sort(), MESES_C = ks.map(k => MESES[+k.slice(5,7)].replace(/^./, c => c.toUpperCase()) + ' ' + k.slice(0,4));
  document.getElementById('fu-head').innerHTML = '<tr><th>Mes</th>' + FUENTES.map(k => `<th class="r grp">Leads ${k.toLowerCase()}</th><th class="r">Matrículas</th><th class="r">Conversión</th>`).join('') + '<th class="r grp">% leads de pauta</th></tr>';
  const tr = (lab, x, tot) => `<tr${tot ? ' class="tr-total"' : ''}><td>${lab}</td>` + FUENTES.map(k => `<td class="r grp">${fN(x[k].lc)}</td><td class="r">${fN(x[k].mat)}</td><td class="r">${fP(div(x[k].mat, x[k].lc))}</td>`).join('') +
    `<td class="r grp">${fP(div(x['Pauta'].lc, FUENTES.reduce((a, k) => a + x[k].lc, 0)))}</td></tr>`;
  document.getElementById('fu-body').innerHTML = ks.slice().reverse().map((k, i) => tr(MESES_C[ks.length - 1 - i], MES[k])).join('') + tr('Total', T, true);
  const C = ADC.c, col = { 'Pauta': C.sumi, 'Orgánico': C.organico, 'Otras fuentes': C.borde };
  const data = { labels: MESES_C, datasets: FUENTES.map(k => ({ type:'bar', label:'Leads ' + k.toLowerCase(), data: ks.map(m => MES[m][k].lc), backgroundColor: col[k], stack:'leads', maxBarThickness:36 })) };
  const opts = { responsive:true, maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
    plugins:{ legend:{position:'bottom'}, tooltip:{callbacks:{label: c => c.dataset.label + ': ' + fN(c.raw)}} },
    scales:{ x:{stacked:true, grid:{display:false}, ticks:{maxRotation:0, autoSkip:true}}, y:{stacked:true, beginAtZero:true, border:{display:false}, ticks:{maxTicksLimit:5}} } };
  if(CHART_FU) CHART_FU.destroy();
  CHART_FU = new Chart(document.getElementById('chart-fu'), { data, options: opts });
}
// fila extra de las tarjetas por nivel
function fuentesNivel(niv){ const n = FU_NIV[niv]; if(!n) return '';
  const it = (l, v, c) => `<div><div class="nm-label">${l}</div><div class="nm-value ${c||''}">${v}</div></div>`, cv = k => div(n[k].mat, n[k].lc);
  return '<div class="nm-grid nm-sub">' + it('Leads orgánicos', fN(n['Orgánico'].lc)) + it('Mat. orgánicas', fN(n['Orgánico'].mat)) + it('Conv. pauta (CRM)', fP(cv('Pauta'))) + it('Conv. orgánica', fP(cv('Orgánico'))) +
    it('Leads otras fuentes', fN(n['Otras fuentes'].lc)) + it('Mat. otras fuentes', fN(n['Otras fuentes'].mat)) + it('Conv. otras fuentes', fP(cv('Otras fuentes'))) + '</div>' }
// ── Programática · Basis DSP (por fechas del rango) ──────────────────────────
function renderBasis(f){
  const { camp, tipo, crea, T } = basis(f);
  const ctr = x => x.imp ? (x.clk / x.imp * 100).toLocaleString('es-CO', {maximumFractionDigits:3}) + '%' : '—';
  const k = (l, v) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-n">${v}</div></div>`;
  document.getElementById('basis-kpis').innerHTML = !T.imp && !T.inv ? '<div class="card vacio">Sin programática de Basis en el rango</div>' :
    '<div class="stats-row">' + k('Inversión (Adv.)', fCOP(T.inv)) + k('Impresiones', fN(T.imp)) + k('Clics', fN(T.clk)) + k('CTR', ctr(T)) + k('eCPM', fCOP(div(T.inv * 1000, T.imp))) + '</div>';
  const cols = '<th class="r">Inversión</th><th class="r">Impresiones</th><th class="r">Clics</th><th class="r">CTR</th><th class="r">eCPM</th>';
  const tds = x => `<td class="r">${fCOP(x.inv)}</td><td class="r">${fN(x.imp)}</td><td class="r">${fN(x.clk)}</td><td class="r">${ctr(x)}</td><td class="r">${fCOP(div(x.inv * 1000, x.imp))}</td>`;
  const tot = `<tr class="tr-total"><td>Total</td>${tds(T)}</tr>`;
  document.getElementById('basis-camp-head').innerHTML = '<tr><th>Campaña</th>' + cols + '</tr>';
  document.getElementById('basis-camp-body').innerHTML = Object.entries(camp).sort((a, b) => b[1].inv - a[1].inv).map(([n, x]) => `<tr><td>${esc(n)}</td>${tds(x)}</tr>`).join('') + tot;
  document.getElementById('basis-tipo-head').innerHTML = '<tr><th>Formato</th>' + cols + '</tr>';
  document.getElementById('basis-tipo-body').innerHTML = Object.entries(tipo).sort((a, b) => b[1].inv - a[1].inv).map(([n, x]) => `<tr><td><span class="nv nv-gen" style="margin:0">${esc(n)}</span></td>${tds(x)}</tr>`).join('');
  const cr = Object.values(crea).sort((a, b) => b.inv - a.inv); PREVIEWS = {}; cr.forEach(c => PREVIEWS[c.id] = c);
  document.getElementById('basis-crea-head').innerHTML = '<tr><th>Creativo</th><th>Formato</th><th>Campaña</th><th>Tamaño</th>' + cols + '<th>Vista previa</th></tr>';
  document.getElementById('basis-crea-body').innerHTML = cr.map(c => `<tr><td title="${esc(c.nm)}">${esc(c.nm)}</td><td>${esc(c.tp)}</td><td>${esc(c.camp)}</td><td>${esc(c.size || '—')}</td>${tds(c)}<td>${c.prev ? `<button class="tbtn" onclick="openPreview('${esc(c.id)}')">Ver</button>` : '—'}</td></tr>`).join('');
}
function openPreview(id){ const p = PREVIEWS[id]; if(!p || !p.prev) return;
  document.getElementById('preview-name').textContent = p.nm; document.getElementById('preview-frame').src = p.prev; document.getElementById('preview-modal').classList.add('open') }
function closePreview(){ document.getElementById('preview-modal').classList.remove('open'); document.getElementById('preview-frame').src = 'about:blank' }
function tog(id){
  OPEN[id] = !OPEN[id]; const ic = document.getElementById('t-' + id); if(ic) ic.classList.toggle('open', OPEN[id]);
  document.querySelectorAll(`tr[data-p="${id}"]`).forEach(tr => {
    tr.classList.toggle('hidden', !OPEN[id]);
    if(tr.classList.contains('lv2')){ const sub = tr.querySelector('.tog').id.slice(2);
      document.querySelectorAll(`tr[data-p="${sub}"]`).forEach(x => x.classList.toggle('hidden', !(OPEN[id] && OPEN[sub]))) } });
}
function expandAll(on){ document.querySelectorAll('#det-body .tog').forEach(t => OPEN[t.id.slice(2)] = on); renderDetalle() }