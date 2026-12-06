/* BP01 Build Progress: live view of how far the Numera build has got.
   Every figure comes from /api/progress, which checks the real database, routes, screen files and test results. */
Numera.screen('progress', {
  mount(el, { api, esc, I, toast, every }) {
    let P = null, f = { mod: '', phase: '1', status: '', q: '' }, open = null, stageSel = null, auto = true;
    const STEP_IC = { spec: 'S', db: 'D', api: 'A', screen: 'U', tests: 'T', review: 'R' };
    const pill = s => s == 'done' ? '<span class="pill ok">Done</span>' : s == 'in_progress' ? '<span class="pill warn">In progress</span>' : '<span class="pill">Not started</span>';
    const meter = (p, ok) => `<div class="meter${ok ? ' ok' : ''}"><span style="width:${Math.max(0, Math.min(100, p))}%"></span></div>`;
    const ago = t => { if (!t) return 'never'; const s = (Date.now() - new Date(t)) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString('en-GB'); };

    el.innerHTML = `<div class="path">Home › <b>Build Progress</b></div>
      <div class="ph"><div><h1>Build Progress</h1><p id="bpAt">Checking…</p></div>
        <div class="tools"><label class="btn t" title="Re-check every 30 seconds"><input type="checkbox" id="bpAuto" checked> Auto refresh</label>
        <button class="btn" id="bpCsv">${I('down')}Export CSV</button><button class="btn p" id="bpRef">${I('refresh')}Check now</button></div></div>
      <section class="kp" id="bpKp"></section>
      <div class="cd"><h2>Stages<span class="note" style="margin-inline-start:auto">Click a stage to filter the feature list</span></h2><div id="bpStages"></div></div>
      <div class="cd"><h2>Screen designs<span class="note" style="margin-inline-start:auto">Designed and approved before they are built</span></h2><div class="tw"><table><thead><tr><th>Screen</th><th>Status</th><th>Date</th><th>Note</th></tr></thead><tbody id="bpDes"></tbody></table></div></div>
      <div class="g">
        <div class="col"><div class="cd"><h2>Stage 0: Foundation checklist</h2><ul class="ls" id="bpFound"></ul></div></div>
        <div class="col">
          <div class="cd"><h2>Database (live)</h2><dl class="kv" id="bpDb"></dl></div>
          <div class="cd"><h2>Automated tests</h2><ul class="ls" id="bpTests"></ul></div>
        </div>
      </div>
      <div class="cd"><h2>Features<span class="note" style="margin-inline-start:auto">A step counts only when the app proves it: table exists, route answers, screen file present, tests pass</span></h2>
        <div class="flt"><select id="fPh"><option value="">All phases</option><option value="1">Phase 1</option><option value="2">Phase 2</option><option value="3">Phase 3</option></select>
          <select id="fMod"><option value="">All modules</option></select>
          <select id="fSt"><option value="">Any status</option><option value="done">Done</option><option value="in_progress">In progress</option><option value="not_started">Not started</option></select>
          <input id="fQ" placeholder="Search feature or ID"><span class="r" id="fCnt"></span></div>
        <div class="tw"><table><thead><tr><th>ID</th><th>Feature</th><th>Module</th><th class="c">Phase</th><th class="c" title="Spec">Spec</th><th class="c">DB</th><th class="c">API</th><th class="c" title="Screen">Screen</th><th class="c">Tests</th><th class="c" title="CA review">Review</th><th>Progress</th><th>Status</th></tr></thead><tbody id="bpF"></tbody></table></div>
        <div class="lg" id="bpLg"></div></div>
      <div class="g">
        <div class="col"><div class="cd"><h2>By module</h2><div class="bars" id="bpMods"></div></div></div>
        <div class="col"><div class="cd"><h2>Code written</h2><dl class="kv" id="bpCode"></dl></div>
          <div class="cd"><h2>Build log</h2><ul class="ls" id="bpLog"></ul></div></div>
      </div>`;
    const $ = s => el.querySelector(s);

    function kpis() {
      const s = P.summary, t = P.tests.results, pass = t.filter(x => x.ok).length;
      $('#bpKp').innerHTML = [
        ['Stage 0 Foundation', s.foundationPct + '%', `${P.stages[0].done} of ${P.stages[0].total} checks`, s.foundationPct == 100 ? 'ok' : 'info'],
        ['Phase 1 (first sellable version)', s.phase1Pct + '%', `${P.features.filter(x => x.phase == 1).length} features`, 'info'],
        ['Features started / done', `${s.inProgress} / ${s.done}`, `of ${s.features} in the plan`, 'warn'],
        ['Tests passing', `${pass} / ${t.length}`, `last run ${ago(P.tests.ranAt)}`, pass == t.length && t.length ? 'ok' : 'bad'],
      ].map(([l, v, sub, c]) => `<div><small>${l}</small><b>${v}</b><span class="pill ${c}">${esc(sub)}</span></div>`).join('');
    }
    function stages() {
      $('#bpStages').innerHTML = P.stages.map(s => `<div class="stg${stageSel == s.id ? ' on' : ''}" data-stage="${s.id}" style="cursor:pointer"><div><b>${esc(s.name)}</b><small>${esc(s.goal)}</small></div>
        ${meter(s.pct, s.pct == 100)}<em>${s.pct}%</em><span class="cnt">${s.foundation ? `${s.done} of ${s.total} checks` : `${s.started} started · ${s.done} done · ${s.total} features`}</span></div>`).join('');
    }
    function found() {
      $('#bpFound').innerHTML = P.foundation.map(x => `<li><span class="chk ${x.done ? 'ok' : 'no'}">${x.done ? '✓' : '·'}</span><span>${esc(x.label)}</span><span class="r note">${esc(x.detail)}</span></li>`).join('');
    }
    function dbcard() {
      const d = P.db;
      if (!d.ok) { $('#bpDb').innerHTML = `<dt>Status</dt><dd><span class="pill bad">Not connected</span></dd><dt>Error</dt><dd>${esc(d.error || '')}</dd>`; return; }
      const c = d.counts;
      $('#bpDb').innerHTML = [['Status', '<span class="pill ok">Connected</span>'], ['PostgreSQL', esc(String(d.version).split(' ')[0])], ['Size', d.size], ['Tables', d.tables], ['Functions / triggers', `${d.functions} / ${d.triggers}`],
        ['Migrations', d.migrations.map(m => `<code class="code">${esc(m.file)}</code>`).join('<br>')],
        ['GST states / units / rates', `${c.states} / ${c.units} / ${c.gst_rates}`], ['Account groups / voucher types', `${c.groups} / ${c.vtypes}`],
        ['Settings / roles', `${c.settings} / ${c.roles}`], ['Companies / ledgers / vouchers', `${c.companies} / ${c.ledgers} / ${c.vouchers}`], ['Audit log rows', c.audit_rows]]
        .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    }
    function tests() {
      const t = P.tests.results;
      $('#bpTests').innerHTML = t.length ? t.map(x => `<li><span class="chk ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'}</span><span>${esc(x.name)}${x.ok ? '' : `<br><small class="note">${esc(x.error)}</small>`}</span>${x.ms ? `<span class="r note">${x.ms} ms</span>` : ''}</li>`).join('')
        : '<li class="empty">No test run yet. Run <code>npm test</code>.</li>';
    }
    function cell(st) {
      if (st.done) return '<span class="st ok" title="Done">✓</span>';
      if (st.detail.length) return `<span class="st part" title="Missing: ${esc(st.missing.join(', '))}">…</span>`;
      return '<span class="st no" title="Not started">·</span>';
    }
    function feats() {
      const st = P.stages.find(s => s.id == stageSel);
      const rows = P.features.filter(x => (!f.phase || x.phase == f.phase) && (!f.mod || x.module == f.mod) && (!f.status || x.status == f.status)
        && (!f.q || (x.id + ' ' + x.name + ' ' + x.desc).toLowerCase().includes(f.q.toLowerCase()))
        && (!st || st.foundation || (x.phase == st.phase && (!st.modules || st.modules.includes(x.module)))));
      $('#fCnt').textContent = `${rows.length} features${st ? ' in ' + st.name : ''}`;
      $('#bpF').innerHTML = rows.map(x => `<tr class="fx${open == x.id ? ' sel' : ''}" data-f="${x.id}"><td class="code">${x.id}</td><td class="wr"><b>${esc(x.name)}</b></td><td class="wr">${esc(x.module)}</td><td class="c">P${x.phase}</td>
        ${P.steps.map(s => `<td class="c">${cell(x.steps[s.key])}</td>`).join('')}<td>${meter(x.pct, x.pct == 100)}<small class="note">${x.pct}%</small></td><td>${pill(x.status)}</td></tr>
        ${open == x.id ? `<tr class="xp"><td colspan="12"><div class="note" style="margin-bottom:6px">${esc(x.desc)}</div><div class="ev">${P.steps.map(s => {
          const v = x.steps[s.key];
          return `<div><h5>${v.done ? '✓' : '·'} ${s.label} <small class="note">(${s.weight}%)</small></h5><small class="note">${esc(s.help)}</small>
            ${v.detail.map(d => `<code>${esc(d)}</code>`).join('')}${v.missing.map(d => `<code class="miss">missing: ${esc(d)}</code>`).join('')}${!v.detail.length && !v.done ? '<code>not started</code>' : ''}</div>`;
        }).join('')}</div></td></tr>` : ''}`).join('') || '<tr><td colspan="12" class="empty">No features match.</td></tr>';
      $('#bpLg').innerHTML = P.steps.map(s => `<span><b>${s.label}</b> ${s.weight}%</span>`).join('') + '<span><span class="st ok">✓</span>proved</span><span><span class="st part">…</span>started, something missing</span><span><span class="st no">·</span>not started</span>';
    }
    function mods() {
      const m = {}; P.features.filter(x => !f.phase || x.phase == f.phase).forEach(x => { (m[x.module] ||= []).push(x.pct); });
      $('#bpMods').innerHTML = Object.entries(m).map(([k, a]) => { const p = Math.round(a.reduce((s, v) => s + v, 0) / a.length); return `<div class="br" style="grid-template-columns:180px minmax(0,1fr) 64px"><span>${esc(k)}</span><div><span style="width:${p}%"></span></div><em>${p}% · ${a.length}</em></div>`; }).join('')
        + `<div class="note">${f.phase ? 'Phase ' + f.phase : 'All phases'}; average progress and feature count per module.</div>`;
    }
    function code() {
      const c = P.code, tot = Object.values(c).reduce((a, x) => a + x.lines, 0);
      $('#bpCode').innerHTML = Object.entries(c).map(([k, v]) => `<dt>${k[0].toUpperCase() + k.slice(1)}</dt><dd>${v.files} files · ${v.lines.toLocaleString('en-IN')} lines</dd>`).join('') +
        `<dt><b>Total</b></dt><dd><b>${tot.toLocaleString('en-IN')} lines</b></dd><dt>API routes</dt><dd>${P.routes.length}</dd>`;
    }
    function log() {
      $('#bpLog').innerHTML = P.log.map(x => { const d = new Date(x.date); return `<li><span class="dt">${d.getDate()}<small>${d.toLocaleString('en-GB', { month: 'short' })}</small></span><span>${esc(x.text)}</span><span class="r pill info">${x.stage}</span></li>`; }).join('');
    }
    function design() {
      const L = { approved: ['ok', 'Approved'], built: ['ok', 'Built'], in_design: ['warn', 'In design'], review: ['info', 'Waiting for your review'], not_started: ['', 'Not started'] };
      $('#bpDes').innerHTML = (P.design || []).map(d => { const [c, t] = L[d.status] || ['', d.status];
        const name = /^https:\/\//.test(d.link || '') ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">${esc(d.screen)}</a>` : esc(d.screen);
        return `<tr><td class="wr"><b>${name}</b></td><td><span class="pill ${c}">${t}</span></td><td>${d.date ? new Date(d.date).toLocaleDateString('en-GB') : ''}</td><td class="wr">${esc(d.note || '')}</td></tr>`; }).join('');
    }
    function render() { design(); kpis(); stages(); found(); dbcard(); tests(); feats(); mods(); code(); log(); }

    async function load(manual) {
      try {
        P = await api('/api/progress');
        $('#bpAt').textContent = `Checked live ${new Date(P.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · ${P.source}`;
        const sel = $('#fMod'); if (sel.options.length == 1) [...new Set(P.features.map(x => x.module))].forEach(m => sel.add(new Option(m, m)));
        render(); if (manual) toast('Progress checked');
      } catch (e) { $('#bpAt').textContent = 'Could not reach the server: ' + e.message; }
    }
    $('#fPh').value = f.phase;
    $('#fPh').onchange = e => { f.phase = e.target.value; feats(); mods(); };
    $('#fMod').onchange = e => { f.mod = e.target.value; feats(); };
    $('#fSt').onchange = e => { f.status = e.target.value; feats(); };
    $('#fQ').oninput = e => { f.q = e.target.value; feats(); };
    $('#bpF').onclick = e => { const r = e.target.closest('[data-f]'); if (!r) return; open = open == r.dataset.f ? null : r.dataset.f; feats(); };
    $('#bpStages').onclick = e => { const r = e.target.closest('[data-stage]'); if (!r) return; stageSel = stageSel == r.dataset.stage ? null : r.dataset.stage;
      const s = P.stages.find(x => x.id == stageSel); if (s && !s.foundation) { f.phase = String(s.phase); $('#fPh').value = f.phase; } stages(); feats(); mods(); };
    $('#bpRef').onclick = () => load(true);
    $('#bpAuto').onchange = e => { auto = e.target.checked; };
    $('#bpCsv').onclick = () => {
      const q = v => `"${String(v).replace(/"/g, '""')}"`;
      const rows = [['ID', 'Module', 'Feature', 'Phase', ...P.steps.map(s => s.label), 'Progress %', 'Status'],
        ...P.features.map(x => [x.id, x.module, x.name, x.phase, ...P.steps.map(s => x.steps[s.key].done ? 'Yes' : x.steps[s.key].detail.length ? 'Partly' : 'No'), x.pct, x.status.replace('_', ' ')])];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.download = `numera-progress-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    };
    load();
    if (!window.NUMERA_SNAPSHOT) every(() => { if (auto && document.visibilityState == 'visible') load(); }, 30000);
    else { $('#bpRef').style.display = 'none'; $('#bpCsv').style.display = 'none'; $('#bpAuto').parentElement.outerHTML = '<span class="pill ok">Updates live</span>'; Numera.onLive = () => load(); }
  }
});
