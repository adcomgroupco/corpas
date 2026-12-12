/* Seguimiento de CPL de Search Medicina (Corpas): filtros y render. La lectura y los cálculos están en datos-corpas.js; la capa visual, en assets/ds. */
const { fCOP, fDate, addDays } = CORPAS.util;
const { GOAL, WARN, OPT_DATE, EVENTOS, PERIODOS, PER_DEF, DAYS, S, fN, fN1, div, fP0, tcls, bcls, plain, isAgg, sum, perDe } = CORPAS.sem;
let QUICK = PER_DEF, CPLV = 'dia', CHARTS = {};

const fail = msg => { document.getElementById('ld-msg').textContent = msg };
CORPAS.cargar('sem', 'extra').then(() => {
  prepare();
  const t = new Date().toLocaleString('es-CO', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  document.getElementById('last-upd').textContent = 'Datos cargados: ' + t;
  document.getElementById('last-upd-side').textContent = t;
  document.getElementById('loading').style.display = 'none';
}).catch(e => fail(e.message));

function prepare(){
  document.getElementById('quick').innerHTML = PERIODOS.map(([k, a, b]) =>
    `<button class="qbtn" data-q="${k}" onclick="setQuick('${k}')" title="${fDate(a)} ${a.slice(0,4)} – ${fDate(b)} ${b.slice(0,4)}">Periodo ${k}</button>`).join('');
  setQuick(QUICK || PER_DEF);
}
function setQuick(k){
  const p = perDe(k) || perDe(PER_DEF);
  document.getElementById('f-desde').value = p[1];
  document.getElementById('f-hasta').value = p[2] < S.last ? p[2] : S.last;   // un periodo en curso llega hasta el último día con datos
  QUICK = p[0]; render() }
function onDate(){ QUICK = ''; render() }
function setCplVista(v){ CPLV = v; document.querySelectorAll('[data-cv]').forEach(b => b.classList.toggle('on', b.dataset.cv === v)); render() }

function kpi(label, value, sub, extra = '', cls = ''){ return `<div class="stat"><div class="stat-l">${label}</div><div class="stat-n${cls ? ' ' + cls : ''}">${value}</div><div class="stat-s">${sub}</div>${extra}</div>` }
function bar(v){ if(!isFinite(v)) return ''; const p = Math.min(GOAL / v, 1);
  return `<div class="kpi-bwrap"><div class="kpi-brow"><span>Objetivo ${fCOP(GOAL)}</span><span>${v <= GOAL ? 'en objetivo' : fCOP(v - GOAL) + ' arriba'}</span></div><div class="kpi-bar"><div class="kpi-bfill ${bcls(v)}" style="width:${Math.round(p*100)}%"></div></div></div>` }

function render(){
  document.querySelectorAll('#quick .qbtn').forEach(b => b.classList.toggle('on', b.dataset.q === QUICK));
  const a = document.getElementById('f-desde').value, b = document.getElementById('f-hasta').value;
  const rows = Object.values(DAYS).filter(x => x.d >= a && x.d <= b && x.inv > 0).sort((x,y) => x.d < y.d ? -1 : 1);
  if(!rows.length){ document.getElementById('kpi-grid').innerHTML = '<div class="sec-note">Sin inversión en el rango elegido.</div>'; return }
  const T = sum(rows), nd = rows.length, cP = div(T.inv, T.lp), cC = div(T.inv, T.lc);
  const yAgo = d => (+d.slice(0,4) - 1) + d.slice(4);
  const prev = QUICK
    ? Object.values(DAYS).filter(x => x.d >= yAgo(a) && x.d <= yAgo(b) && x.inv > 0)              // mismas fechas, un año antes
    : Object.values(DAYS).filter(x => x.d < rows[0].d && x.inv > 0).sort((x,y) => x.d < y.d ? -1 : 1).slice(-nd);
  const P = sum(prev), pP = div(P.inv, P.lp);
  const prevTxt = QUICK ? `las mismas fechas de ${a.slice(0,4) - 1}` : `los ${nd} días activos previos`;
  const dlt = isFinite(pP) && isFinite(cP) ? cP / pP - 1 : NaN;
  const L = DAYS[S.last], c7 = div(L.inv7, L.lp7), need = Math.ceil(T.inv / GOAL);
  document.getElementById('rango-note').textContent = `${QUICK ? 'Periodo ' + QUICK + ' · ' : ''}${fDate(rows[0].d)} – ${fDate(rows[rows.length-1].d)} · ${nd} días con inversión · datos de pauta hasta ${fDate(S.last)}`;

  const cr7 = div(L.inv7, L.lc7), pC = div(P.inv, P.lc), dC = isFinite(pC) && isFinite(cC) ? cC / pC - 1 : NaN;
  const pct = v => isFinite(v) ? `<span class="${v <= 0 ? 't-pos' : 't-neg'}">${v > 0 ? '+' : ''}${fN1(v * 100)} %</span>` : '—';
  const brecha = have => have >= need ? '<span class="t-pos">en objetivo</span>' : `faltan <b class="t-neg">${fN(need - have)}</b> leads`;
  const k5 = [
    kpi('<span class="obj">Objetivo principal</span><br>CPL CRM', fCOP(cC), `${fN(T.lc)} leads en HubSpot · ${brecha(T.lc)}`, bar(cC)),
    kpi('<span class="obj">Primer objetivo</span><br>CPL Google', `<span class="${tcls(cP)}">${fCOP(cP)}</span>`, `${fN(T.lp)} leads de Google · ${brecha(T.lp)}`, bar(cP)),
    kpi('Inversión', fCOP(T.inv), `${fCOP(T.inv / nd)} al día · con $50.000 por lead son ${fN(need)} leads`),
    kpi('Leads CRM', fN(T.lc), `${fN1(T.lc / nd)} al día${S.crmHoy ? ` · hoy van ${S.crmHoy}` : ''}${T.lp ? ` · ${fN1(T.lc / T.lp * 100)} % de los de Google` : ''}`),
    kpi('Leads Google', fN(T.lp), `${fN1(T.lp / nd)} al día`),
  ];
  document.getElementById('kpi-grid').innerHTML = '<div class="stats-hero">' + k5.slice(0, 3).join('') + '</div>';
  document.getElementById('kpi-grid2').innerHTML = '<div class="stats-row">' + k5.slice(3).join('') + [
    kpi('CPL CRM últimos 7 días', `<span class="${tcls(cr7)}">${fCOP(cr7)}</span>`, `al ${fDate(S.last)} · ${fCOP(L.inv7)} y ${fN(L.lc7)} leads CRM`),
    kpi('CPL Google últimos 7 días', `<span class="${tcls(c7)}">${fCOP(c7)}</span>`, `al ${fDate(S.last)} · ${fN(L.lp7)} leads de Google`),
    kpi(QUICK ? 'vs. un año antes' : 'vs. periodo anterior', `CRM ${pct(dC)} · Google ${pct(dlt)}`, prev.length ? `frente a ${prevTxt} (CRM ${fCOP(pC)} · Google ${fCOP(pP)})` : `sin inversión en ${prevTxt}`, '', 'txt'),
    kpi('Días en objetivo', `CRM ${rows.filter(x => div(x.inv7, x.lc7) <= GOAL).length} · Google ${rows.filter(x => div(x.inv7, x.lp7) <= GOAL).length}`, `de ${nd} días, con CPL de 7 días ≤ $50.000`, '', 'txt'),
  ].join('') + '</div>';

  // antes / después
  const act = Object.values(DAYS).filter(x => x.inv > 0).sort((x,y) => x.d < y.d ? -1 : 1);
  const aft = act.filter(x => x.d >= OPT_DATE), bef = act.filter(x => x.d < OPT_DATE && x.d >= perDe(PER_DEF)[1]).slice(-Math.max(aft.length, 7));
  const A = sum(aft), B = sum(bef);
  const cm = (t, X, n) => kpi(t, n ? `CRM ${fCOP(div(X.inv, X.lc))}` : '—', n ? `CPL Google ${fCOP(div(X.inv, X.lp))} · ${n} días · ${fCOP(X.inv)} · ${fN(X.lc)} leads CRM · ${fN(X.lp)} de Google` : 'todavía sin días con datos');
  const ch = aft.length ? div(A.inv, A.lc) / div(B.inv, B.lc) - 1 : NaN, chG = aft.length ? div(A.inv, A.lp) / div(B.inv, B.lp) - 1 : NaN;
  document.getElementById('cmp-grid').innerHTML = cm(`Antes · ${bef.length ? fDate(bef[0].d) + ' – ' + fDate(bef[bef.length-1].d) : '—'}`, B, bef.length)
    + cm(`Después · desde ${fDate(OPT_DATE)}`, A, aft.length)
    + kpi('Cambio', aft.length ? `CRM ${pct(ch)} · Google ${pct(chG)}` : '—', aft.length < 7 ? 'menos de 7 días después: todavía no es concluyente' : 'mismo número de días a cada lado', '', 'txt');

  // tabla diaria
  const ev = Object.fromEntries(EVENTOS.map(e => [e[0], e[1]])), lag = addDays(S.last, -2);
  document.getElementById('dia-body').innerHTML = rows.slice().reverse().map(x => { const g7 = div(x.inv7, x.lp7), r7 = div(x.inv7, x.lc7), lg = x.d >= lag ? ' lagc' : '';
    return `<tr class="${ev[x.d] ? 'ev' : ''} ${x.d >= lag ? 'lag' : ''}"><td>${fDate(x.d)}</td><td class="r">${fCOP(x.inv)}</td><td class="r grp">${fN(x.lc)}</td><td class="r">${fCOP(div(x.inv, x.lc))}</td><td class="r grp${lg}">${fN(x.lp)}</td><td class="r${lg}">${fCOP(div(x.inv, x.lp))}</td><td class="r grp ${tcls(r7)}">${fCOP(r7)}</td><td class="r ${tcls(g7)}">${fCOP(g7)}</td><td class="grp">${ev[x.d] || ''}</td></tr>` }).join('')
    + `<tr class="tr-total"><td>Total</td><td class="r">${fCOP(T.inv)}</td><td class="r grp">${fN(T.lc)}</td><td class="r ${tcls(cC)}">${fCOP(cC)}</td><td class="r grp">${fN(T.lp)}</td><td class="r ${tcls(cP)}">${fCOP(cP)}</td><td class="r grp"></td><td class="r"></td><td class="grp"></td></tr>`;

  document.getElementById('log').innerHTML = EVENTOS.slice().reverse().map(e => `<li><time datetime="${e[0]}">${fDate(e[0])}</time><span>${e[2]}</span></li>`).join('');
  charts(rows);
  renderExtra(rows, a, b);
}

// líneas verticales en las fechas de la bitácora
let KEYS = [];
const eventLines = {id: 'eventLines', afterDatasetsDraw(chart){
  const {ctx, chartArea: a, scales: {x}} = chart; let n = 0;
  ctx.save(); ctx.strokeStyle = ADC.c.prog; ctx.fillStyle = ADC.c.prog; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
  ctx.font = '500 12px Inter, sans-serif';
  EVENTOS.forEach(([d, t]) => { const i = KEYS.indexOf(d); if(i < 0) return; const px = x.getPixelForValue(i), w = ctx.measureText(t).width;
    ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
    ctx.fillText(t, px + 4 + w > a.right ? px - w - 4 : px + 4, a.top + 12 + (n++ % 3) * 14) });
  ctx.restore() }};

function charts(rows){
  Object.values(CHARTS).forEach(c => c.destroy()); KEYS = rows.map(x => x.d);
  const C = ADC.c;
  const labels = rows.map(x => fDate(x.d)), grid = C.piedra, yK = v => '$' + Math.round(v / 1000) + 'k';
  const base = {responsive: true, maintainAspectRatio: false, animation: false, interaction: {mode: 'index', intersect: false},
    plugins: {legend: {display: false}}, scales: {x: {grid: {display: false}, ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 12}}}};
  const v7 = CPLV === '7d', cp = rows.map(x => v7 ? div(x.inv7, x.lp7) : div(x.inv, x.lp)), cc = rows.map(x => v7 ? div(x.inv7, x.lc7) : div(x.inv, x.lc));
  const vals = [...cp, ...cc].filter(isFinite).sort((p, q) => p - q), cap = Math.max(GOAL * 2, (vals[Math.floor(vals.length * .9)] || GOAL) * 1.15);
  const clip = v => isFinite(v) ? Math.min(v, cap) : null;
  CHARTS.cpl = new Chart(document.getElementById('chart-cpl'), {type: 'line',
    data: {labels, datasets: [
      {label: 'CPL Google', data: cp.map(clip), borderColor: C.googleB, backgroundColor: C.googleB, borderWidth: 2, pointRadius: 2, tension: 0, spanGaps: true, borderDash: [5, 3]},
      {label: 'CPL CRM', data: cc.map(clip), borderColor: C.sumi, backgroundColor: C.sumi, borderWidth: 3, pointRadius: 3, tension: 0, spanGaps: true},
      {label: 'Objetivo', data: rows.map(() => GOAL), borderColor: C.ok, borderWidth: 2, pointRadius: 0}]},
    options: {...base, scales: {...base.scales, y: {min: 0, max: cap, grid: {color: grid}, ticks: {callback: yK}}},
      plugins: {...base.plugins, tooltip: {callbacks: {label: c => `${c.dataset.label}: ${fCOP(c.dataset.label === 'Objetivo' ? GOAL : (c.datasetIndex === 0 ? cp : cc)[c.dataIndex])}`}}}},
    plugins: [eventLines]});
  const yAx = {min: 0, grid: {color: grid}, border: {display: false}};
  CHARTS.vol = new Chart(document.getElementById('chart-vol'), { type: 'bar',
    data: {labels, datasets: [{label: 'Inversión', data: rows.map(x => x.inv), backgroundColor: C.sec, maxBarThickness: 18}]},
    options: {...base, scales: {...base.scales, y: {...yAx, ticks: {callback: yK, maxTicksLimit: 6}}},
      plugins: {...base.plugins, tooltip: {callbacks: {label: c => 'Inversión: ' + fCOP(c.raw)}}}},
    plugins: [eventLines]});
  CHARTS.volL = new Chart(document.getElementById('chart-vol-l'), { type: 'line',
    data: {labels, datasets: [
      {label: 'Leads Google', data: rows.map(x => x.lp), borderColor: C.googleB, backgroundColor: C.googleB, pointRadius: 2, borderWidth: 2, borderDash: [5, 3]},
      {label: 'Leads CRM', data: rows.map(x => x.lc), borderColor: C.sumi, backgroundColor: C.sumi, pointRadius: 3, borderWidth: 3}]},
    options: {...base, scales: {...base.scales, y: {...yAx, ticks: {maxTicksLimit: 6}}},
      plugins: {...base.plugins, tooltip: {callbacks: {label: c => `${c.dataset.label}: ${fN(c.raw)}`}}}},
    plugins: [eventLines]});
}

// ── Impresiones perdidas y competencia ──────────────────────────────────────
function renderExtra(rows, a, b){
  ['imp', 'mix'].forEach(k => { if(CHARTS[k]){ CHARTS[k].destroy(); delete CHARTS[k] } });
  const off = msg => { ['imp-kpis','comp-kpis'].forEach(id => document.getElementById(id).innerHTML = `<div class="card extra-off">${msg}</div>`);
    document.getElementById('comp-body').innerHTML = ''; document.getElementById('term-body').innerHTML = '' };
  if(!S.extra){ off('No se encontró el archivo de cuota de impresiones y competencia (../data/seguimiento-medicina-search.json). Se genera con el script del repo Meta-Ads-CLI.'); return }
  document.getElementById('imp-note').textContent = `API de Google Ads · datos hasta ${fDate(S.extra.hasta)} · actualizado ${S.extra.generado.replace('T', ' ')}`;
  const IMP = Object.fromEntries(S.extra.impresiones.map(x => [x.d, x]));
  const inR = S.extra.impresiones.filter(x => x.d >= a && x.d <= b && x.elig > 0);
  const last7 = S.extra.impresiones.filter(x => x.elig > 0).slice(-7);
  const before = S.extra.impresiones.filter(x => x.d >= '2026-10-05' && x.d <= '2026-10-07' && x.elig > 0);
  const R = isAgg(inR), L = isAgg(last7), B = isAgg(before);
  const sub = (k, inv) => `últimos 7 días ${fP0(L?.[k])} · antes de la optimización ${fP0(B?.[k])}`;
  const tone = (v, good) => !isFinite(v) ? '' : (good ? v >= .5 : v <= .2) ? 't-pos' : (good ? v >= .3 : v <= .4) ? 't-mid' : 't-neg';
  document.getElementById('imp-kpis').innerHTML = !R ? '<div class="card extra-off">Sin datos de impresiones en el rango.</div>' : [
    kpi('Cuota de impresiones', `<span class="${tone(R.is, true)}">${fP0(R.is)}</span>`, sub('is')),
    kpi('Perdidas por ranking', `<span class="${tone(R.rank, false)}">${fP0(R.rank)}</span>`, sub('rank')),
    kpi('Perdidas por presupuesto', `<span class="${tone(R.budget, false)}">${fP0(R.budget)}</span>`, sub('budget')),
    kpi('Impresiones en la parte superior', fP0(R.top), sub('top')),
  ].join('');
  const days = rows.map(x => x.d), lab = days.map(fDate), grid = ADC.c.piedra;
  const base = {responsive: true, maintainAspectRatio: false, animation: false, interaction: {mode: 'index', intersect: false},
    plugins: {legend: {display: false}}, scales: {x: {stacked: true, grid: {display: false}, ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 12}}}};
  const share = (d, k) => { const x = IMP[d]; return x && x.elig ? (k === 'is' ? x.impr : x[k]) / x.elig * 100 : null };
  CHARTS.imp = new Chart(document.getElementById('chart-imp'), {type: 'bar',
    data: {labels: lab, datasets: [
      {label: 'Ganadas', data: days.map(d => share(d, 'is')), backgroundColor: ADC.c.sumi},
      {label: 'Perdidas por ranking', data: days.map(d => share(d, 'rank')), backgroundColor: ADC.c.organico},
      {label: 'Perdidas por presupuesto', data: days.map(d => share(d, 'budget')), backgroundColor: ADC.c.google}]},
    options: {...base, scales: {...base.scales, y: {stacked: true, min: 0, max: 100, grid: {color: grid}, ticks: {callback: v => v + ' %'}}},
      plugins: {...base.plugins, tooltip: {callbacks: {label: c => `${c.dataset.label}: ${c.raw === null ? '—' : Math.round(c.raw) + ' %'}`}}}},
    plugins: [eventLines]});

  // competencia
  const fams = S.extra.familias.map(f => ({...f, re: new RegExp(f.patron)}));
  const negDe = fam => S.extra.negativas.filter(n => fams.find(f => f.fam === fam).re.test(plain(n)));
  const comp = S.extra.competidores.filter(x => x.d >= a && x.d <= b), mix = S.extra.mezcla.filter(x => x.d >= a && x.d <= b);
  const sumBy = (list, k) => list.reduce((acc, x) => { const o = acc[x[k]] = acc[x[k]] || {cost:0, conv:0, clicks:0}; o.cost += x.cost; o.conv += x.conv; o.clicks += x.clicks || 0; return acc }, {});
  const M = sumBy(mix, 'tipo'), totT = Object.values(M).reduce((s, x) => s + x.cost, 0);
  const C = M['Competidores'] || {cost:0, conv:0}, rest = {cost: totT - C.cost, conv: Object.entries(M).filter(([k]) => k !== 'Competidores').reduce((s, [, x]) => s + x.conv, 0)};
  const lastD = S.extra.hasta, w1 = addDays(lastD, -6), w0a = addDays(lastD, -13), w0b = addDays(lastD, -7);
  const cw = (f, x0, x1) => S.extra.competidores.filter(x => x.fam === f && x.d >= x0 && x.d <= x1).reduce((s, x) => s + x.cost, 0);
  const C7 = S.extra.competidores.filter(x => x.d >= w1).reduce((s, x) => s + x.cost, 0), C7p = S.extra.competidores.filter(x => x.d >= w0a && x.d <= w0b).reduce((s, x) => s + x.cost, 0);
  const F = sumBy(comp, 'fam'), rowsF = Object.entries(F).sort((p, q) => q[1].cost - p[1].cost);
  const activos = rowsF.filter(([f, x]) => !negDe(f).length && x.cost > 0);
  document.getElementById('comp-kpis').innerHTML = [
    kpi('Gasto en competidores', fCOP(C.cost), `${totT ? Math.round(C.cost / totT * 100) : 0} % del gasto en términos del rango`),
    kpi('CPL competidores', `<span class="${tcls(div(C.cost, C.conv))}">${fCOP(div(C.cost, C.conv))}</span>`, `resto de búsquedas: ${fCOP(div(rest.cost, rest.conv))} · ${fN(C.conv)} conv.`),
    kpi('Últimos 7 días', fCOP(C7), `7 días previos: ${fCOP(C7p)} · ${C7p ? (C7 > C7p ? '+' : '') + fN1((C7 / C7p - 1) * 100) + ' %' : '—'}`),
    kpi('Competidores sin negativa', `<span class="${activos.length ? 't-neg' : 't-pos'}">${activos.length}</span>`, activos.length ? activos.slice(0, 4).map(([f]) => f).join(', ') + (activos.length > 4 ? '…' : '') : 'todos los que gastaron tienen negativa'),
  ].join('');
  document.getElementById('comp-note').textContent = `${rowsF.length} universidades con gasto en el rango`;
  document.getElementById('comp-body').innerHTML = rowsF.map(([f, x]) => { const ng = negDe(f), w = cw(f, w1, lastD), wp = cw(f, w0a, w0b);
    return `<tr><td>${f}</td><td>${ng.length ? `<span class="comp-tag ct-neg" title="${ng.join(', ')}">Con negativa</span>` : '<span class="comp-tag ct-act">Sin negativa</span>'}</td><td class="r grp">${fCOP(x.cost)}</td><td class="r">${C.cost ? fN1(x.cost / C.cost * 100) + ' %' : '—'}</td><td class="r">${fN(x.clicks)}</td><td class="r">${fN1(x.conv)}</td><td class="r ${tcls(div(x.cost, x.conv))}">${fCOP(div(x.cost, x.conv))}</td><td class="r grp">${fCOP(w)}</td><td class="r">${fCOP(wp)}</td></tr>` }).join('')
    + `<tr class="tr-total"><td>Total competidores</td><td></td><td class="r grp">${fCOP(C.cost)}</td><td class="r">100 %</td><td class="r"></td><td class="r">${fN1(C.conv)}</td><td class="r ${tcls(div(C.cost, C.conv))}">${fCOP(div(C.cost, C.conv))}</td><td class="r grp">${fCOP(C7)}</td><td class="r">${fCOP(C7p)}</td></tr>`;
  const T = {}; S.extra.terminos.filter(x => x.d >= a && x.d <= b).forEach(x => { const o = T[x.term] = T[x.term] || {fam: x.fam, cost:0, conv:0, clicks:0}; o.cost += x.cost; o.conv += x.conv; o.clicks += x.clicks });
  const sin = Object.entries(T).filter(([, x]) => x.conv < 1).sort((p, q) => q[1].cost - p[1].cost).slice(0, 12);
  document.getElementById('term-body').innerHTML = sin.length ? sin.map(([t, x]) => `<tr><td>${t}</td><td>${x.fam}</td><td class="r">${fCOP(x.cost)}</td><td class="r">${fN(x.clicks)}</td></tr>`).join('') : '<tr><td colspan="4">Sin términos de competidores sin conversiones en el rango.</td></tr>';
  const tipos = ['Marca', 'Genérico Medicina', 'Competidores'], colors = {'Marca': ADC.c.sumi, 'Genérico Medicina': ADC.c.borde, 'Competidores': ADC.c.google};
  const byDay = {}; S.extra.mezcla.forEach(x => { (byDay[x.d] = byDay[x.d] || {})[x.tipo] = x.cost });
  CHARTS.mix = new Chart(document.getElementById('chart-mix'), {type: 'bar',
    data: {labels: lab, datasets: tipos.map(t => ({label: t, backgroundColor: colors[t], data: days.map(d => { const o = byDay[d] || {}, tt = tipos.reduce((s, k) => s + (o[k] || 0), 0); return tt ? (o[t] || 0) / tt * 100 : null })}))},
    options: {...base, plugins: {legend: {display: true, position: 'bottom', labels: {boxWidth: 10}}, tooltip: {callbacks: {label: c => `${c.dataset.label}: ${c.raw === null ? '—' : Math.round(c.raw) + ' %'}`}}},
      scales: {...base.scales, y: {stacked: true, min: 0, max: 100, grid: {color: grid}, ticks: {callback: v => v + ' %'}}}},
    plugins: [eventLines]});
}

