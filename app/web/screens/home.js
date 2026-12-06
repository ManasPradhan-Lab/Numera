/* HOME: dashboard. Business figures arrive with Stage 1; until then it shows the company and build status. */
Numera.screen('home', {
  async mount(el, { api, esc, I }) {
    const h = new Date().getHours(), c = Numera.company || {};
    el.innerHTML = `<div class="path">Home › <b>Dashboard</b></div>
      <div class="ph"><div><h1>${h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'}, Manas</h1>
        <p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        <div class="tools"><button class="btn" data-go="CO01">${I('gear')}Company Settings</button><button class="btn p" data-go="BP01">${I('build')}Build Progress</button></div></div>
      <section class="kp" id="hk"></section>
      <div class="g"><div class="col">
        <div class="cd"><h2>Company<button class="btn t" data-go="CO01">Settings</button></h2><dl class="kv">
          <dt>Name</dt><dd>${esc(c.name || '')}</dd><dt>Constitution</dt><dd>${esc((c.constitution || '').replace('_', ' '))}</dd>
          <dt>State</dt><dd>${esc(c.state || '')}</dd><dt>Books from</dt><dd>${c.books_from ? new Date(c.books_from).toLocaleDateString('en-GB') : ''}</dd><dt>Year</dt><dd>${esc(c.fy || '')}</dd></dl></div>
      </div><div class="col">
        <div class="cd"><h2>What is ready<button class="btn t" data-go="BP01">Details</button></h2><ul class="ls" id="hr"></ul></div>
      </div></div>
      <p class="note">Sales, cash and dues figures appear here once vouchers can be entered (Stage 1).</p>`;
    try {
      const p = await api('/api/progress'), s = p.summary;
      el.querySelector('#hk').innerHTML = [['Foundation', s.foundationPct + '%'], ['Phase 1 progress', s.phase1Pct + '%'], ['Features started', s.inProgress + ' of ' + s.features], ['Tests passing', p.tests.results.filter(t => t.ok).length + ' of ' + p.tests.results.length]]
        .map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('');
      el.querySelector('#hr').innerHTML = p.foundation.slice(0, 9).map(x => `<li><span class="chk ${x.done ? 'ok' : 'no'}">${x.done ? '✓' : '·'}</span><span>${esc(x.label)}</span></li>`).join('');
    } catch (e) { el.querySelector('#hk').innerHTML = `<div><small>Server</small><b>Offline</b></div>`; }
  }
});
