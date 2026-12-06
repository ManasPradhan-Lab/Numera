/* CO01 Company Settings, GR01 Account Groups, RF01 GST reference data, US01 Roles. Read-only for now; editing comes with sign-in. */
Numera.screen('settings', {
  async mount(el, { tab = 'settings', api, esc }) {
    const T = [['settings', 'Company Settings', 'CO01'], ['groups', 'Account Groups', 'GR01'], ['reference', 'GST States, Units, Rates', 'RF01'], ['roles', 'Users and Roles', 'US01']];
    const cur = T.find(t => t[0] == tab) || T[0];
    el.innerHTML = `<div class="path">Settings › <b>${cur[1]}</b></div>
      <div class="ph"><div><h1>${cur[1]}</h1><p>${esc((Numera.company || {}).name || '')} · read-only until sign-in is built</p></div></div>
      <div class="cd"><div class="tabs">${T.map(t => `<button class="${t[0] == cur[0] ? 'on' : ''}" data-go="${t[2]}">${t[1]}</button>`).join('')}</div><div id="sb" class="tw"><div class="empty">Loading…</div></div></div>`;
    const box = el.querySelector('#sb'), cid = (Numera.company || {}).id;
    const table = (head, rows) => `<table><thead><tr>${head.map(h => `<th${h.endsWith(' ') ? ' class="num"' : ''}>${h.trim()}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
    try {
      if (cur[0] == 'settings') {
        const r = await api(`/api/companies/${cid}/settings`); let last = '';
        box.innerHTML = table(['Section', 'Setting', 'Value', 'Key'], r.map(s => { const sec = s.section != last ? (last = s.section) : ''; const v = typeof s.value == 'boolean' ? (s.value ? 'Yes' : 'No') : (s.value === '' ? '—' : s.value);
          return `<tr><td><b>${esc(sec)}</b></td><td>${esc(s.label)}${s.help ? `<br><small class="note">${esc(s.help)}</small>` : ''}</td><td>${esc(v)}</td><td class="code">${esc(s.key)}</td></tr>`; }));
      } else if (cur[0] == 'groups') {
        const r = await api(`/api/companies/${cid}/groups`), N = { A: 'Asset', L: 'Liability', I: 'Income', E: 'Expense' };
        box.innerHTML = table(['Group', 'Under', 'Nature', 'Affects gross profit', 'Schedule III head'], r.map(g => `<tr><td>${g.parent ? '&nbsp;&nbsp;&nbsp;' : '<b>'}${esc(g.name)}${g.parent ? '' : '</b>'}</td><td>${esc(g.parent || 'Primary')}</td><td>${N[g.nature]}</td><td>${g.affects_gross ? 'Yes' : 'No'}</td><td class="code">${esc(g.schedule3 || '')}</td></tr>`));
      } else if (cur[0] == 'reference') {
        const r = await api('/api/reference');
        box.innerHTML = `<div class="g3" style="padding:14px"><div class="cd"><h2>GST states (${r.states.length})</h2><div class="tw">${table(['Code', 'State'], r.states.map(s => `<tr><td class="code">${s.code}</td><td>${esc(s.name)}${s.is_ut ? ' <span class="pill">UT</span>' : ''}</td></tr>`))}</div></div>
          <div class="cd"><h2>GST rates (${r.gstRates.length})</h2><div class="tw">${table(['Rate ', 'From', 'To', 'Note'], r.gstRates.map(g => `<tr><td class="num">${g.rate}%</td><td>${new Date(g.valid_from).toLocaleDateString('en-GB')}</td><td>${g.valid_to ? new Date(g.valid_to).toLocaleDateString('en-GB') : '—'}</td><td style="white-space:normal">${esc(g.note || '')}</td></tr>`))}</div></div>
          <div class="cd"><h2>Units, UQC (${r.units.length})</h2><div class="tw">${table(['Code', 'Unit'], r.units.map(u => `<tr><td class="code">${u.code}</td><td>${esc(u.name)}</td></tr>`))}</div></div></div>`;
      } else {
        const r = await api('/api/reference');
        box.innerHTML = table(['Role', 'What they can do'], r.roles.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.description)}</td></tr>`));
      }
    } catch (e) { box.innerHTML = `<div class="empty">Could not load: ${esc(e.message)}</div>`; }
  }
});
