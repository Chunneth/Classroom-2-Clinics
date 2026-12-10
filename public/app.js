{
const POLL_MS = 5000;
const IDLE_MS = 2 * 60 * 1000;
const MAX = 2;
const SLOTS = ['10:00–11:00am','11:00am–12:00pm','1:00–2:00pm','2:00–3:00pm'];
const CLASSES = {
  class2: {
    name: 'Classroom 2',
    range: 'Tuesday, January 19 – Friday, January 29, 2027',
    weeks: [
      [{d:'2027-01-18',na:'No school — Martin Luther King Jr. Day'},{d:'2027-01-19'},{d:'2027-01-20'},{d:'2027-01-21'},{d:'2027-01-22'}],
      [{d:'2027-01-25'},{d:'2027-01-26'},{d:'2027-01-27'},{d:'2027-01-28'},{d:'2027-01-29'}]
    ]
  },
  class4: {
    name: 'Classroom 4',
    range: 'Monday, February 1 – Friday, February 12, 2027',
    weeks: [
      [{d:'2027-02-01'},{d:'2027-02-02'},{d:'2027-02-03'},{d:'2027-02-04'},{d:'2027-02-05'}],
      [{d:'2027-02-08'},{d:'2027-02-09'},{d:'2027-02-10'},{d:'2027-02-11'},{d:'2027-02-12'}]
    ]
  }
};

// Coordinator mode: open the page as  yoursite.netlify.app/?admin=YOUR_KEY  to remove any sign-up.
const ADMIN = new URLSearchParams(location.search).get('admin') || '';

let cls = null;          // 'class2' | 'class4' | null (chooser screen)
let bookings = [];
let loaded = false;
let lastJson = '';
const api = () => `/api/bookings?class=${cls}`;

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateOf = iso => { const [y,m,d] = iso.split('-').map(Number); return new Date(y, m-1, d); };
const isWed = iso => dateOf(iso).getDay() === 3;
const label = iso => dateOf(iso).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
const short = iso => { const t = dateOf(iso); return [t.toLocaleDateString('en-US',{weekday:'short'}), t.getDate()]; };
const dayBookings = d => bookings.filter(b => b.date === d);
const statusEl = document.getElementById('status');
const say = t => { statusEl.textContent = t; };

// Edit tokens for this device's own sign-ups, so a parent can remove only their own.
const myTokens = () => { try { return JSON.parse(localStorage.getItem('clinic-tokens') || '{}'); } catch(e) { return {}; } };
const saveToken = (id, tok) => { try { const t = myTokens(); t[id] = tok; localStorage.setItem('clinic-tokens', JSON.stringify(t)); } catch(e) {} };
const canRemove = id => !!ADMIN || !!myTokens()[id];

function render(){
  const cal = document.getElementById('cal');
  if (!cls) { cal.innerHTML = ''; return; }
  if (!loaded) { cal.innerHTML = '<p class="wk">Loading sign-ups…</p>'; return; }
  cal.innerHTML = CLASSES[cls].weeks.map((wk, i) => `<h2 class="wk">Week ${i+1}</h2><div class="grid">${wk.map(day => {
    const [wd, dn] = short(day.d);
    if (day.na) return `<section class="day na"><div class="dh"><b>${wd} ${dn}</b></div><p>${esc(day.na)}</p></section>`;
    const bs = dayBookings(day.d), full = bs.length >= MAX, wed = isWed(day.d);
    const items = SLOTS.map((t, si) => {
      const b = bs.find(x => x.slot === si);
      if (b) {
        const x = canRemove(b.id) ? `<button class="x" data-del="${esc(b.id)}" aria-label="Remove ${esc(b.name)}">×</button>` : '';
        return `<li class="slot ${b.mode==='Remote'?'r':'p'}"><span class="t">${t}</span><span class="who">${esc(b.name)}${x}</span><span class="m">${esc(b.mode)}</span></li>`;
      }
      if (full) return `<li class="slot closed"><span class="t">${t}</span><span>Unavailable</span></li>`;
      return `<li><button class="slot open" style="width:100%" data-d="${day.d}" data-s="${si}"><span class="t">${t}</span><span class="go">+ Sign up</span></button></li>`;
    }).join('');
    return `<section class="day${full?' full':''}"><div class="dh"><b>${wd} ${dn}</b><span>${full?'Full':`${bs.length} of ${MAX} booked`}</span></div>${wed?'<span class="ro">Remote only</span>':''}<ul class="slots">${items}</ul></section>`;
  }).join('')}</div>`).join('');
}

function apply(list){
  const j = JSON.stringify(list);
  loaded = true;
  if (j === lastJson) return;
  lastJson = j; bookings = list; render();
}

async function refresh(){
  if (!cls) return;
  const want = cls;
  try {
    const r = await fetch(api(), {cache:'no-store'});
    if (!r.ok) throw new Error(r.status);
    const out = await r.json();
    if (want !== cls) return;            // parent switched classroom mid-request
    apply(out.bookings || []);
    if (statusEl.dataset.err) { say(''); delete statusEl.dataset.err; }
  } catch(e) {
    if (want !== cls) return;
    statusEl.dataset.err = '1';
    say('Can’t reach the sign-up sheet right now. Retrying…');
    if (!loaded) { loaded = true; render(); }
  }
}

// Live updates: poll only on a classroom page, while the tab is visible AND someone has used it recently.
// After IDLE_MS with no taps, scrolls or keys, polling stops completely until the person comes back.
let timer = null, lastActive = Date.now(), paused = false;
const pauseBar = document.getElementById('paused');
function stopPoll(){ clearInterval(timer); timer = null; }
function startPoll(){
  stopPoll();
  if (!cls) return;
  timer = setInterval(() => {
    if (document.hidden || !cls) return stopPoll();
    if (Date.now() - lastActive > IDLE_MS) { stopPoll(); paused = true; pauseBar.hidden = false; return; }
    refresh();
  }, POLL_MS);
}
function wake(){
  lastActive = Date.now();
  if (document.hidden || !cls) return;
  if (paused || !timer) { paused = false; pauseBar.hidden = true; refresh(); startPoll(); }
}
['pointerdown','keydown','scroll','touchstart','wheel'].forEach(ev => window.addEventListener(ev, wake, {passive:true}));
document.addEventListener('visibilitychange', () => { document.hidden ? stopPoll() : wake(); });
window.addEventListener('focus', wake);
pauseBar.addEventListener('click', wake);

// Routing: #class2 / #class4 show that classroom's sheet; anything else shows the chooser.
function route(){
  const h = location.hash.slice(1);
  const next = CLASSES[h] ? h : null;
  if (next === cls && (next || !document.getElementById('pick').hidden)) return;
  cls = next; bookings = []; lastJson = ''; loaded = false; paused = false; pauseBar.hidden = true; say('');
  document.getElementById('pick').hidden = !!cls;
  document.getElementById('sheet').hidden = !cls;
  if (cls) {
    document.getElementById('title').textContent = `Clinic Sign Up Sheet – ${CLASSES[cls].name}`;
    document.getElementById('range').textContent = CLASSES[cls].range;
    document.title = `Clinic Sign Up Sheet – ${CLASSES[cls].name}`;
    render(); refresh(); lastActive = Date.now(); startPoll();
  } else {
    document.title = 'Clinic Sign Up Sheet';
    stopPoll(); render();
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

const dlg = document.getElementById('dlg'), ftime = document.getElementById('ftime'), fname = document.getElementById('fname'), ferr = document.getElementById('ferr'), fsave = document.getElementById('fsave'), fwed = document.getElementById('fwed');
const modeIn = document.querySelector('input[name=mode][value="In person"]'), modeRemote = document.querySelector('input[name=mode][value="Remote"]');
let cur = null;
function openForm(d, s){
  cur = d;
  document.getElementById('dt').textContent = 'Sign up — ' + label(d);
  const taken = dayBookings(d).map(b => b.slot);
  ftime.innerHTML = SLOTS.map((t, i) => taken.includes(i) ? '' : `<option value="${i}"${i===s?' selected':''}>${t}</option>`).join('');
  ferr.textContent = '';
  const wed = isWed(d);
  modeRemote.checked = wed; modeIn.checked = false; modeIn.disabled = wed; fwed.hidden = !wed;
  try { fname.value = localStorage.getItem('clinic-name') || ''; } catch(e) {}
  dlg.showModal(); fname.focus();
}
document.getElementById('cal').addEventListener('click', e => {
  const o = e.target.closest('[data-d]'); if (o) return openForm(o.dataset.d, Number(o.dataset.s));
  const x = e.target.closest('[data-del]'); if (x) askDelete(x.dataset.del);
});
document.getElementById('fcancel').onclick = () => dlg.close();
document.getElementById('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = fname.value.trim().replace(/\s+/g,' ');
  let mode = (document.querySelector('input[name=mode]:checked') || {}).value;
  const slot = Number(ftime.value);
  if (isWed(cur)) mode = 'Remote';
  if (!name) { ferr.textContent = 'Please enter your name.'; return; }
  if (!mode) { ferr.textContent = 'Please choose remote or in person.'; return; }
  if (ftime.value === '') { ferr.textContent = 'No times left on this day.'; return; }
  fsave.disabled = true; ferr.textContent = 'Saving…';
  try {
    const r = await fetch(api(), {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({date: cur, slot, name, mode})});
    const out = await r.json().catch(() => ({}));
    if (out.bookings) apply(out.bookings);
    if (!r.ok) { ferr.textContent = out.error || 'Could not save. Please try again.'; return; }
    saveToken(out.booking.id, out.token);
    try { localStorage.setItem('clinic-name', name); } catch(err) {}
    lastJson = ''; apply(out.bookings);
    dlg.close();
    say(`You’re signed up: ${label(cur)}, ${SLOTS[slot]} (${mode}).`);
  } catch(err) {
    ferr.textContent = 'Could not reach the sheet. Please check your connection and try again.';
  } finally { fsave.disabled = false; }
});

const cdlg = document.getElementById('cdlg'); let delId = null;
function askDelete(id){
  const b = bookings.find(x => x.id === id); if (!b) return;
  delId = id;
  document.getElementById('ctext').textContent = `${b.name} — ${label(b.date)}, ${SLOTS[b.slot]} (${b.mode}). The time will open up for other families.`;
  cdlg.showModal();
}
document.getElementById('cno').onclick = () => cdlg.close();
document.getElementById('cfrm').addEventListener('submit', async e => {
  e.preventDefault();
  const b = bookings.find(x => x.id === delId);
  cdlg.close();
  if (!b) return;
  const headers = {};
  const tok = myTokens()[b.id]; if (tok) headers['x-edit-token'] = tok;
  if (ADMIN) headers['x-admin-key'] = ADMIN;
  try {
    const r = await fetch(`${api()}&id=${encodeURIComponent(b.id)}`, {method:'DELETE', headers});
    const out = await r.json().catch(() => ({}));
    if (out.bookings) apply(out.bookings);
    say(r.ok ? `Removed: ${b.name}, ${label(b.date)}.` : (out.error || 'Could not remove. Please try again.'));
  } catch(err) { say('Could not reach the sheet. Please try again.'); }
});

route();
}
