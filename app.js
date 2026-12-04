'use strict';
const MAX = 10;
const KINDS = ['Favourite','Best','Worst','Interesting','Funniest','Weirdest','Secret','Go-to'];
const TOPICS = ['habit','trait','food','drink','memory','song','movie','place','saying','hobby','talent','pet peeve','snack','holiday','fear','dream'];
const READY = ['Always says','You can find them','Their superpower is','We first met','Never leaves home without','Gets way too excited about','Coffee order','Birthday','Works as','Ask them about'];

/* ---------- storage (IndexedDB, stays in this browser) ---------- */
const blank = () => ({people:[], kinds:[], topics:[], prompts:[], best:{}, v:2});
const COLORS = ['Lilac','Pink','Mint','Lemon','Sky','Peach'];
let data = blank();
let db = null;
const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open('randify', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function load() {
  try {
    db = await openDB();
    const saved = await new Promise((ok, no) => {
      const q = db.transaction('kv').objectStore('kv').get('data');
      q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
    });
    if (saved) {
      data = clean(saved);
      // swap the first version's cartoon examples for the photo ones
      if (saved.v !== 2 && data.people.some(p => p.demo)) { data.people = [...data.people.filter(p => !p.demo), ...examples()]; save(); }
    } else { data.people = examples(); save(); }
  } catch (e) { db = null; toast('This browser is blocking storage, so changes will be lost on close.'); }
}
function save() {
  if (!db) return;
  const fail = () => toast('Could not save. Storage may be full. Download a backup.');
  try {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(data, 'data');
    t.onerror = t.onabort = fail;
  } catch (e) { fail(); }
}

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const safeSrc = s => typeof s === 'string' && /^(https?:\/\/|data:image\/)/i.test(s);

// Rebuild saved or imported data so only expected fields get through.
function clean(raw) {
  const str = v => typeof v === 'string' ? v.slice(0, 300) : '';
  const list = v => Array.isArray(v) ? v : [];
  const ids = new Set();
  const keepId = v => { const id = typeof v === 'string' && /^[a-z0-9]+$/.test(v) && !ids.has(v) ? v : uid(); ids.add(id); return id; };
  return {
    v: 2,
    people: list(raw && raw.people).filter(p => p && str(p.name)).map(p => ({
      id: keepId(p.id), name: str(p.name), demo: !!p.demo,
      photos: list(p.photos).filter(safeSrc),
      facements: list(p.facements).filter(f => f && str(f.label) && str(f.answer)).slice(0, MAX).map((f, i) => ({label: str(f.label), answer: str(f.answer), color: Number.isInteger(f.color) && f.color >= 0 && f.color < COLORS.length ? f.color : i % COLORS.length}))
    })),
    kinds: list(raw && raw.kinds).map(str).filter(Boolean),
    topics: list(raw && raw.topics).map(str).filter(Boolean),
    prompts: list(raw && raw.prompts).map(str).filter(Boolean),
    best: Object.fromEntries(Object.entries((raw && raw.best) || {}).filter(([, v]) => Number.isFinite(v)))
  };
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3500);
}
function avatar(p, cls = '', i = 0) {
  const src = p.photos[i];
  return src ? `<img class="${cls}" src="${esc(src)}" alt="" referrerpolicy="no-referrer">`
             : `<div class="noimg ${cls}" aria-hidden="true">${esc([...p.name][0] || '?')}</div>`;
}
const allFacements = () => data.people.flatMap(p => p.facements.map(f => ({p, f})));
function empty(title, text) {
  app.innerHTML = `<div class="panel center"><h2>${title}</h2><p>${text}</p><a class="btn pink" href="#new">Add a Facecard</a></div>`;
}

/* ---------- home ---------- */
let search = '';
function home() {
  const demo = data.people.some(p => p.demo);
  app.innerHTML = `
  <input id="search" type="search" placeholder="Search names or Facements" aria-label="Search" value="${esc(search)}">
  <div class="grid" id="grid"></div>
  ${data.people.length ? '' : `<div class="panel center"><h2>No Facecards yet</h2><p>Tap the big + to add your first person.</p><button class="sun" id="demo">Load examples</button></div>`}
  <details class="panel"><summary>Settings and backup</summary>
    <p>Facecards are saved only on this device. Download a backup to keep them safe.</p>
    <div class="row"><button class="small" id="export">Download backup</button><label class="btn small" for="import">Restore backup</label><input type="file" id="import" accept=".json" hidden>
    ${demo ? '<button class="small" id="nodemo">Remove examples</button>' : ''}</div>
    <p><strong>Add Randify to your phone:</strong> on iPhone, open it in Safari, tap Share, then Add to Home Screen. On Android, open it in Chrome, tap the menu, then Add to Home screen or Install app.</p></details>`;
  const grid = () => {
    const q = search.trim().toLowerCase();
    const found = data.people.filter(p => !q || [p.name, ...p.facements.flatMap(f => [f.label, f.answer])].join(' ').toLowerCase().includes(q));
    $('#grid').innerHTML = found.map(p => `<a class="tile" href="#p-${p.id}">${avatar(p)}<span><strong>${esc(p.name)}</strong><small>${p.demo ? 'Example · ' : ''}${p.facements.length} Facement${p.facements.length === 1 ? '' : 's'}</small></span></a>`).join('')
      || (data.people.length ? '<p>No one matches that search.</p>' : '');
  };
  grid();
  $('#search').oninput = e => { search = e.target.value; grid(); };
  if ($('#demo')) $('#demo').onclick = () => { data.people.push(...examples()); save(); home(); };
  if ($('#nodemo')) $('#nodemo').onclick = () => { data.people = data.people.filter(p => !p.demo); save(); home(); };
  $('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
    a.download = 'randify-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#import').onchange = async e => {
    try {
      const incoming = clean(JSON.parse(await e.target.files[0].text()));
      if (!incoming.people.length) throw 0;
      const have = new Set(data.people.map(p => JSON.stringify([p.name, p.facements])));
      const fresh = incoming.people.filter(p => !have.has(JSON.stringify([p.name, p.facements])));
      data.people.push(...fresh);
      for (const k of ['kinds','topics','prompts']) data[k] = [...new Set([...data[k], ...incoming[k]])];
      save(); home(); toast(`Restored ${fresh.length} Facecard(s).`);
    } catch (err) { toast('That file is not a Randify backup.'); }
  };
}
function examples() {
  const make = (name, photo, pairs) => ({id: uid(), name, demo: true, photos: [`https://randomuser.me/api/portraits/${photo}.jpg`], facements: pairs.map(([label, answer], color) => ({label, answer, color}))});
  return [
    make('Priya', 'women/44', [['Favourite food','mushroom dumplings'],['Worst habit','humming during films'],['Go-to drink','iced chai']]),
    make('Marcus', 'men/32', [['Favourite food','mango sticky rice'],['Best trait','remembers every birthday'],['Interesting memory','got lost inside a hedge maze']]),
    make('Elena', 'women/68', [['Favourite food','cheese toasties'],['Weirdest habit','alphabetising the spice rack'],['Go-to drink','ginger beer']]),
    make('Tom', 'men/75', [['Favourite hobby','building tiny model boats'],['Worst food','canned beetroot'],['Always says','easy peasy']]),
    make('Grace', 'women/65', [['Secret talent','whistling two notes at once'],['Favourite place','the rooftop garden'],['Coffee order','oat flat white']]),
    make('Daniel', 'men/46', [['Best memory','seeing snow for the first time'],['Go-to snack','salted popcorn'],['Biggest fear','pigeons indoors']])
  ];
}
// Drawn stand-ins, used when a stock photo cannot load (offline or blocked).
function drawn(photo) {
  const looks = {
    'women/44': ['#ff4fa3','#b97a50','#1d1210','long'], 'men/32': ['#46c8ff','#8d5a3b','#17100c','short'],
    'women/68': ['#3ee6b0','#f4c9a8','#c8772e','bob'],  'men/75': ['#ffd23f','#f0c3a0','#9a9a9a','bald'],
    'women/65': ['#a98bff','#e2ac85','#4a2c1a','bun'],  'men/46': ['#ff9d5c','#d99a6c','#2c1b12','beard']
  };
  const [bg, skin, hair, style] = looks[photo] || looks['men/32'];
  const behind = {long:'<path d="M20 90V45a30 30 0 0 1 60 0v45Z"/>', bob:'<path d="M20 68V45a30 30 0 0 1 60 0v23Z"/>', bun:'<circle cx="50" cy="15" r="12"/>'}[style] || '';
  const top = style === 'bald' ? '<path d="M25 52q-3-14 6-20l3 14ZM75 52q3-14-6-20l-3 14Z"/>' : '<path d="M25 47C23 14 77 14 75 47C66 31 40 40 25 47Z"/>';
  const beard = style === 'beard' ? '<path d="M27 56q3 30 23 30t23-30q-8 12-23 11t-23-11Z"/>' : '';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><g fill="${hair}">${behind}</g><path d="M18 100q4-22 32-22t32 22Z" fill="#fff"/><ellipse cx="50" cy="52" rx="25" ry="29" fill="${skin}"/><g fill="${hair}">${top}${beard}</g><circle cx="40" cy="51" r="3" fill="#2a1457"/><circle cx="60" cy="51" r="3" fill="#2a1457"/><path d="M41 64q9 8 18 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`);
}
document.addEventListener('error', e => {
  const t = e.target, m = t.tagName === 'IMG' && t.src.match(/randomuser\.me\/api\/portraits\/(\w+\/\d+)/);
  if (m) t.src = drawn(m[1]);
}, true);

/* ---------- bottom sheet ---------- */
const sheet = $('#sheet');
function openSheet(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function closeSheet() { if (sheet.open) sheet.close(); }
sheet.onclick = e => { if (e.target === sheet) closeSheet(); };

/* ---------- Facement editor ---------- */
function facementSheet(person, index, changed) {
  const old = person.facements[index];
  if (!old && person.facements.length >= MAX) return toast(`A Facecard holds up to ${MAX} Facements.`);
  const f = old ? {...old} : {label:'', answer:'', color: person.facements.length % COLORS.length};
  let kind = null, topic = null, tidy = false;
  openSheet(`
    <div class="sheethead"><h2>${old ? 'Edit Facement' : 'New Facement'}</h2><button class="small" id="close">Close</button></div>
    <h3>What kind?</h3><div class="chips" id="kinds"></div>
    <h3>About what?</h3><div class="chips" id="topics"></div>
    <h3>Ready-made prompts</h3><div class="chips" id="ready"></div>
    <div class="row"><input id="word" maxlength="60" aria-label="Your own word or prompt" placeholder="Add your own word"></div>
    <div class="row"><button class="small" data-add="kinds">+ as a kind</button><button class="small" data-add="topics">+ as a topic</button><button class="small" data-add="prompts">+ as a prompt</button><button class="small chip" id="tidy" aria-pressed="false">Remove my words</button></div>
    <label for="flabel">Prompt (edit it any way you like)</label><input id="flabel" maxlength="120" value="${esc(f.label)}" placeholder="e.g. Favourite food">
    <label for="fanswer">Answer</label><textarea id="fanswer" maxlength="200" rows="2" placeholder="Their answer">${esc(f.answer)}</textarea>
    <label>Colour</label><div class="chips" id="colors">${COLORS.map((c, i) => `<button class="swatch c${i}" data-c="${i}" aria-label="${c}" aria-pressed="${i === f.color}"></button>`).join('')}</div>
    <p id="err" role="alert"></p>
    <button class="mint wide" id="ok">Save Facement</button>
    ${old ? `<div class="row center"><button class="small" id="up" ${index ? '' : 'disabled'}>Move up</button><button class="small" id="down" ${index < person.facements.length - 1 ? '' : 'disabled'}>Move down</button>
      <button class="small" id="copy" ${person.facements.length < MAX ? '' : 'disabled'}>Duplicate</button><button class="small pink" id="del">Delete</button></div>` : ''}`);
  const setLabel = text => { f.label = text; $('#flabel').value = text; };
  const compose = () => {
    if (topic) setLabel(kind ? `${kind} ${topic}` : topic[0].toUpperCase() + topic.slice(1));
    else if (kind) setLabel(kind + ' ');
  };
  const chips = () => {
    const fill = (id, built, own, active, choose) => {
      const box = $(id); box.innerHTML = '';
      [...built, ...own].forEach(v => {
        const mine = own.includes(v), b = document.createElement('button');
        b.className = 'chip small'; b.textContent = tidy && mine ? `${v} ×` : v;
        b.setAttribute('aria-pressed', v === active);
        b.onclick = () => {
          if (tidy) { if (!mine) return; own.splice(own.indexOf(v), 1); save(); } else choose(v);
          chips();
        };
        box.append(b);
      });
    };
    fill('#kinds', KINDS, data.kinds, kind, v => { kind = kind === v ? null : v; compose(); });
    fill('#topics', TOPICS, data.topics, topic, v => { topic = topic === v ? null : v; compose(); });
    fill('#ready', READY, data.prompts, f.label, v => { kind = topic = null; setLabel(v); });
  };
  chips();
  $$('[data-add]', sheet).forEach(b => b.onclick = () => {
    const v = $('#word').value.trim(), key = b.dataset.add;
    if (!v) { $('#err').textContent = 'Type your word in the box first.'; return $('#word').focus(); }
    if (!data[key].includes(v)) { data[key].push(v); save(); }
    if (key === 'kinds') { kind = v; compose(); } else if (key === 'topics') { topic = v; compose(); } else { kind = topic = null; setLabel(v); }
    $('#word').value = ''; $('#err').textContent = ''; chips();
  });
  $('#tidy').onclick = e => { tidy = !tidy; e.target.setAttribute('aria-pressed', tidy); chips(); };
  $('#flabel').oninput = e => f.label = e.target.value;
  $('#fanswer').oninput = e => f.answer = e.target.value;
  $$('[data-c]', sheet).forEach(b => b.onclick = () => { f.color = +b.dataset.c; $$('[data-c]', sheet).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#close').onclick = closeSheet;
  const done = () => { closeSheet(); changed(); };
  $('#ok').onclick = () => {
    f.label = f.label.trim(); f.answer = f.answer.trim();
    if (!f.label || !f.answer) return $('#err').textContent = 'Add both a prompt and an answer.';
    if (old) person.facements[index] = f; else person.facements.push(f);
    done();
  };
  if (!old) return;
  const move = by => { const a = person.facements; [a[index], a[index + by]] = [a[index + by], a[index]]; done(); };
  $('#up').onclick = () => move(-1);
  $('#down').onclick = () => move(1);
  $('#copy').onclick = () => { person.facements.splice(index + 1, 0, {...old}); done(); };
  $('#del').onclick = e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; return e.target.textContent = 'Tap again to delete'; }
    person.facements.splice(index, 1); done();
  };
}
function facementList(person, changed) {
  $('#flist').innerHTML = person.facements.map((f, i) => `<button class="facement c${f.color}" data-f="${i}"><strong>${esc(f.label)}</strong><span>${esc(f.answer)}</span><em>Edit</em></button>`).join('')
    + (person.facements.length < MAX ? '<button class="wide sun" id="addf">+ Add a Facement</button>' : '<p>This card is full.</p>');
  $('#count').textContent = `${person.facements.length}/${MAX}`;
  $$('[data-f]').forEach(b => b.onclick = () => facementSheet(person, +b.dataset.f, changed));
  if ($('#addf')) $('#addf').onclick = () => facementSheet(person, person.facements.length, changed);
}

/* ---------- photos ---------- */
function photoPicker(person, changed) {
  const box = $('#photos');
  box.innerHTML = `<div class="thumbs">${person.photos.map((src, i) => `<div class="thumb"><button data-main="${i}" aria-label="Make photo ${i + 1} the main photo"><img src="${esc(src)}" alt="" referrerpolicy="no-referrer"></button><button class="small" data-x="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('')}</div>
    ${person.photos.length > 1 ? '<p>Tap a photo to make it the main one.</p>' : ''}
    <label class="btn sky wide" for="file">Choose or take a photo</label><input type="file" id="file" accept="image/*" multiple hidden>
    <div class="row"><input id="url" type="url" aria-label="Photo web address" placeholder="or paste an image address"><button class="small" id="addurl">Add</button></div>`;
  const redo = () => { changed(); if (box.isConnected) photoPicker(person, changed); };
  $$('[data-x]', box).forEach(b => b.onclick = () => { person.photos.splice(+b.dataset.x, 1); redo(); });
  $$('[data-main]', box).forEach(b => b.onclick = () => { person.photos.unshift(...person.photos.splice(+b.dataset.main, 1)); redo(); });
  $('#file').onchange = async e => {
    for (const file of [...e.target.files]) {
      try { person.photos.push(await shrink(file)); }
      catch (err) { toast(`Could not read ${file.name}. Try a JPG or PNG.`); }
    }
    redo();
  };
  $('#addurl').onclick = () => {
    const url = $('#url').value.trim();
    if (!/^https?:\/\//i.test(url)) return toast('Paste an address that starts with http or https.');
    const img = new Image(); img.referrerPolicy = 'no-referrer';
    img.onload = () => { person.photos.push(url); redo(); };
    img.onerror = () => toast('No image loaded from that address. Use the direct image link.');
    img.src = url;
  };
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 800 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(url); }
}


/* ---------- new Facecard, one step at a time ---------- */
let draft = null, step = 0;
function add() {
  draft = draft || {id: uid(), name:'', photos:[], facements:[]};
  const titles = ['Add a photo','What is their name?','Add Facements'];
  app.innerHTML = `<div class="dots" aria-label="Step ${step + 1} of 3">${titles.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    <h1>${titles[step]}</h1><div class="panel" id="body"></div>
    <div class="row between"><button id="back">${step ? 'Back' : 'Discard'}</button><button class="mint" id="next">${step === 2 ? 'Finish' : 'Next'}</button></div>`;
  const body = $('#body');
  if (step === 0) { body.innerHTML = '<div id="photos"></div><p>You can skip this and add one later.</p>'; photoPicker(draft, () => {}); }
  if (step === 1) {
    body.innerHTML = `<input id="name" maxlength="60" aria-label="Name" placeholder="Name" enterkeyhint="next" value="${esc(draft.name)}">`;
    $('#name').oninput = e => draft.name = e.target.value;
    $('#name').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#next').click(); } };
  }
  if (step === 2) {
    body.innerHTML = `<p><strong id="count"></strong> Facements for ${esc(draft.name)}</p><div id="flist"></div>`;
    const redraw = () => facementList(draft, redraw);
    redraw();
  }
  $('#back').onclick = () => { if (step) { step--; add(); } else { draft = null; location.hash = 'home'; } };
  $('#next').onclick = () => {
    if (step === 1 && !draft.name.trim()) return toast('Type a name first.');
    if (step < 2) { step++; return add(); }
    draft.name = draft.name.trim();
    const id = draft.id;
    data.people.push(draft); save(); draft = null; step = 0;
    location.hash = 'p-' + id; toast('Facecard saved.');
  };
}

/* ---------- profile: tap anything to edit ---------- */
function profile(id) {
  const p = data.people.find(x => x.id === id);
  if (!p) { location.hash = 'home'; return; }
  app.innerHTML = `<a class="btn small" href="#home">‹ All Facecards</a>
    <div class="center">${avatar(p, 'hero')}<h1>${esc(p.name)}</h1><button class="small sky" id="editp">Edit name and photos</button></div>
    <h2>Facements <span id="count"></span></h2><div id="flist"></div>`;
  const keep = () => { delete p.demo; save(); };
  const redraw = () => facementList(p, () => { keep(); redraw(); });
  redraw();
  $('#editp').onclick = () => {
    openSheet(`<div class="sheethead"><h2>Name and photos</h2><button class="small mint" id="close">Done</button></div>
      <label for="name">Name</label><input id="name" maxlength="60" value="${esc(p.name)}">
      <label>Photos</label><div id="photos"></div>
      <div class="row center"><button class="small pink" id="delp">Delete this Facecard</button></div>`);
    photoPicker(p, keep);
    $('#name').oninput = e => { const v = e.target.value.trim(); if (v) { p.name = v; keep(); } };
    $('#close').onclick = closeSheet;
    sheet.onclose = () => { sheet.onclose = null; if (location.hash === '#p-' + id && data.people.includes(p)) profile(id); };
    $('#delp').onclick = e => {
      if (!e.target.dataset.sure) { e.target.dataset.sure = 1; return e.target.textContent = 'Tap again to delete'; }
      data.people = data.people.filter(x => x !== p); save(); closeSheet(); location.hash = 'home';
    };
  };
}

/* ---------- Flip Pop (swipe revision) ---------- */
let deck = [], got = 0, total = 0, hideName = true, flipKeys = null;
function flip() {
  if (!data.people.length) return empty('Nothing to flip yet', 'Add a Facecard to start revising.');
  deck = shuffle(data.people); total = deck.length; got = 0; card();
}
function card() {
  if (!deck.length) {
    app.innerHTML = `<div class="panel center"><h2>Deck complete!</h2><p>You popped all ${total} cards.</p><button class="mint" id="again">Go again</button></div>`;
    $('#again').onclick = flip; flipKeys = null; return;
  }
  const p = deck[0];
  app.innerHTML = `
  <div class="row center"><strong>${got} of ${total} learned</strong><button class="small chip" id="hide" aria-pressed="${hideName}">Hide names on front</button></div>
  <div class="scene"><div class="drag"><div class="card" tabindex="0" role="button" aria-label="Flip card">
    <div class="face">${avatar(p, '', Math.floor(Math.random() * p.photos.length))}<div class="cap"><h2>${hideName ? 'Who is this?' : esc(p.name)}</h2>Tap to flip</div></div>
    <div class="face back" aria-hidden="true"><h2>${esc(p.name)}</h2>${p.facements.map(f => `<div class="facement c${f.color}"><strong>${esc(f.label)}</strong><span>${esc(f.answer)}</span></div>`).join('') || '<p>No Facements yet.</p>'}</div>
  </div></div></div>
  <div class="row center"><button class="pink" id="no">← Again</button><button class="mint" id="yes">Got it →</button></div>
  <p class="center">Swipe left to see it again, right if you know it.</p>`;
  const c = $('.card'), drag = $('.drag'), scene = $('.scene');
  const turn = () => { const on = c.classList.toggle('flipped'); $('.back').setAttribute('aria-hidden', !on); };
  const answer = ok => { deck.shift(); if (ok) got++; else deck.push(p); card(); };
  let x0 = null, y0 = 0, moved = false;
  scene.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; moved = false; };
  scene.onpointermove = e => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - y0)) { moved = true; scene.setPointerCapture(e.pointerId); }
    if (moved) drag.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
  };
  scene.onpointerup = e => {
    if (x0 === null) return;
    const dx = e.clientX - x0; x0 = null; drag.style.transform = '';
    if (moved && Math.abs(dx) > 90) answer(dx > 0);
  };
  scene.onpointercancel = () => { x0 = null; drag.style.transform = ''; };
  c.onclick = () => { if (!moved) turn(); moved = false; };
  $('#yes').onclick = () => answer(true);
  $('#no').onclick = () => answer(false);
  $('#hide').onclick = () => { hideName = !hideName; card(); };
  flipKeys = e => {
    if (e.key === 'ArrowRight') answer(true);
    else if (e.key === 'ArrowLeft') answer(false);
    else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === c) { e.preventDefault(); turn(); }
  };
}
document.addEventListener('keydown', e => { if (flipKeys) flipKeys(e); });

/* ---------- shared round logic ---------- */
const ROUNDS = 10;
function run(game, title, question) {
  const queue = shuffle(allFacements()).slice(0, ROUNDS);
  let n = 0, score = 0;
  const next = () => {
    if (n >= queue.length) {
      const pct = Math.round(score / queue.length * 100);
      data.best[game] = Math.max(pct, data.best[game] || 0); save();
      app.innerHTML = `<div class="panel center"><h2>${score} out of ${queue.length}</h2><p>Your best ${title} score is ${data.best[game]}%.</p><button class="mint" id="again">Play again</button></div>`;
      $('#again').onclick = () => run(game, title, question); return;
    }
    app.innerHTML = `<h1>${title}</h1><p><strong>Question ${n + 1} of ${queue.length} · Score ${score}</strong></p><div class="panel" id="q"></div><div class="row center" id="after"></div>`;
    question(queue[n], $('#q'), ok => {
      if (ok) score++;
      n++;
      $('#after').innerHTML = '<button class="violet">Next</button>';
      $('#after button').onclick = next;
      $('#after button').focus({preventScroll: true});
    });
  };
  next();
}

/* ---------- Fill the Gap ---------- */
const norm = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(cur[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = cur;
  }
  return row[b.length];
}
function close(guess, truth) {
  const g = norm(guess), t = norm(truth);
  if (!t) return guess.trim() === truth.trim(); // emoji or symbol answers
  if (/\d/.test(t)) return g === t;
  return !!g && distance(g, t) <= (t.length > 8 ? 2 : t.length > 4 ? 1 : 0);
}
function makeGap(answer) {
  const words = answer.split(/\s+/);
  if (words.length < 3) return {before:'', hidden: answer, after:''};
  const skip = new Set(['the','and','with','their','they','that','from','into','for','of','a','an','to','in','on','at','is','my']);
  const options = words.map((w, i) => ({i, w: w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')})).filter(o => o.w.length > 2 && !skip.has(o.w.toLowerCase()));
  if (!options.length) return {before:'', hidden: answer, after:''};
  const o = pick(options), at = words[o.i].indexOf(o.w);
  return {
    before: [...words.slice(0, o.i), words[o.i].slice(0, at)].join(' '),
    hidden: o.w,
    after: [words[o.i].slice(at + o.w.length), ...words.slice(o.i + 1)].join(' ')
  };
}
function gapGame() {
  run('gap', 'Fill the Gap', ({p, f}, box, done) => {
    const g = makeGap(f.answer);
    box.innerHTML = `${avatar(p, 'hero')}<h2 class="center">${esc(p.name)}</h2>
      <p class="quote">${esc(f.label)}:<br>${esc(g.before)} <span id="gap">_____</span>${/^\s|^$/.test(g.after) ? ' ' : ''}${esc(g.after)}</p>
      <form class="row"><input id="guess" autocomplete="off" aria-label="Missing words" placeholder="Fill the gap"><button class="mint">Check</button></form>
      <div class="row center"><button class="small sun" id="hint">Hint</button></div><p class="center" id="res"></p>`;
    $('#hint').onclick = () => $('#res').textContent = `Starts with "${[...g.hidden][0]}" and has ${[...g.hidden].length} characters.`;
    $('form', box).onsubmit = e => {
      e.preventDefault();
      if ($('#guess').disabled) return;
      if (!$('#guess').value.trim()) return toast('Type a guess first.');
      const ok = close($('#guess').value, g.hidden);
      $('#guess').disabled = true; $('form button', box).disabled = true; $('#hint').disabled = true;
      $('#gap').textContent = g.hidden;
      $('#res').textContent = ok ? 'Yes! Nailed it.' : `Not quite. It was "${g.hidden}".`;
      done(ok);
    };
  });
}

/* ---------- FaceMatch (three choices) ---------- */
// Other people who could not also be a correct answer.
const decoys = (p, f) => data.people.filter(o => o !== p && norm(o.name) !== norm(p.name) && !o.facements.some(x => norm(x.label) === norm(f.label) && norm(x.answer) === norm(f.answer)));
function otherAnswers(p, f) {
  const mine = new Set(p.facements.filter(x => x.label === f.label).map(x => norm(x.answer)));
  const pool = allFacements().filter(o => o.p !== p).map(o => o.f);
  const same = shuffle(pool.filter(x => x.label === f.label)), rest = shuffle(pool.filter(x => x.label !== f.label));
  const seen = new Set(mine), out = [];
  for (const x of [...same, ...rest]) if (!seen.has(norm(x.answer))) { seen.add(norm(x.answer)); out.push(x.answer); }
  return out.slice(0, 2);
}
function threeChoice(box, options, correct, done) {
  const wrap = $('.choices', box);
  shuffle(options).forEach(o => {
    const b = document.createElement('button');
    b.innerHTML = o.html; b.dataset.ok = o.value === correct ? 1 : '';
    b.onclick = () => {
      $$('button', wrap).forEach(x => { x.disabled = true; if (x.dataset.ok) x.classList.add('right'); });
      if (!b.dataset.ok) b.classList.add('wrong');
      $('#res').textContent = b.dataset.ok ? 'Match!' : 'Not this time. The right one is green.';
      done(!!b.dataset.ok);
    };
    wrap.append(b);
  });
}
let matchMode = 'who';
function match() {
  const enough = data.people.filter(p => p.facements.length).length >= 1 && data.people.length >= 3;
  if (!enough) return empty('FaceMatch needs three faces', 'Add at least three Facecards, with some Facements, to play.');
  app.innerHTML = `<h1>FaceMatch</h1><div class="panel center"><p>Choose how to play.</p><div class="row center">
    <button class="pink" data-m="who">Who is it?</button><button class="sky" data-m="what">What's their answer?</button></div></div>`;
  $$('[data-m]').forEach(b => b.onclick = () => { matchMode = b.dataset.m; playMatch(); });
}
function playMatch() {
  run('match-' + matchMode, 'FaceMatch', ({p, f}, box, done) => {
    const others = matchMode === 'who' ? shuffle(decoys(p, f)).slice(0, 2) : [];
    const answers = otherAnswers(p, f);
    // Fall back to the other style when there aren't two fair wrong choices.
    if (matchMode === 'who' ? others.length === 2 : answers.length < 2 && decoys(p, f).length >= 2) {
      const faces = others.length === 2 ? others : shuffle(decoys(p, f)).slice(0, 2);
      box.innerHTML = `<p class="quote">${esc(f.label)}:<br>“${esc(f.answer)}”</p><p class="center">Who is it?</p><div class="choices"></div><p class="center" id="res"></p>`;
      threeChoice(box, [p, ...faces].map(o => ({value: o.id, html: `${avatar(o)}<div>${esc(o.name)}</div>`})), p.id, done);
    } else if (answers.length === 2) {
      box.innerHTML = `${avatar(p, 'hero')}<h2 class="center">${esc(p.name)}</h2><p class="quote">${esc(f.label)}?</p><div class="choices words"></div><p class="center" id="res"></p>`;
      threeChoice(box, [f.answer, ...answers].map(a => ({value: a, html: esc(a)})), f.answer, done);
    } else {
      box.innerHTML = '<p class="center" id="res">These Facements are too alike to make three choices. Add some variety.</p>';
      done(false);
    }
  });
}

/* ---------- Pair Pop ---------- */
function pairs() {
  const set = shuffle(data.people).slice(0, 4);
  let sel = null, left = set.length, misses = 0;
  app.innerHTML = `<h1>Pair Pop</h1><p>Tap a face, then tap its name.</p><div class="pairs"><div id="a"></div><div id="b"></div></div><div class="row center" id="after"></div>`;
  const faces = shuffle(set), names = shuffle(set);
  faces.forEach((p, i) => {
    const b = document.createElement('button'); b.innerHTML = avatar(p); b.setAttribute('aria-label', `Face ${i + 1}`); b.setAttribute('aria-pressed', false);
    b.onclick = () => { $$('#a button').forEach(x => x.setAttribute('aria-pressed', x === b)); sel = {p, b}; };
    $('#a').append(b);
  });
  names.forEach(p => {
    const b = document.createElement('button'); b.textContent = p.name;
    b.onclick = () => {
      if (!sel) return toast('Tap a face first.');
      if (sel.p.name !== p.name) { misses++; return toast('Not a pair. Try again.'); }
      for (const x of [b, sel.b]) { x.disabled = true; x.classList.add('right'); x.setAttribute('aria-pressed', false); }
      sel = null;
      if (!--left) {
        $('#after').innerHTML = `<strong>All paired with ${misses} miss${misses === 1 ? '' : 'es'}!</strong><button class="violet">Play again</button>`;
        $('#after button').onclick = pairs;
      }
    };
    $('#b').append(b);
  });
}
function games() {
  const gap = allFacements().length > 0, pair = data.people.length >= 2;
  app.innerHTML = `<h1>Mini games</h1>
  <div class="panel"><h2>Fill the Gap</h2><p>Type the missing words of a Facement.</p><button class="pink" id="g1" ${gap ? '' : 'disabled'}>Play</button>${gap ? '' : '<p>Add a Facement to unlock.</p>'}</div>
  <div class="panel"><h2>Pair Pop</h2><p>Match faces to names.</p><button class="sky" id="g2" ${pair ? '' : 'disabled'}>Play</button>${pair ? '' : '<p>Add two Facecards to unlock.</p>'}</div>`;
  $('#g1').onclick = gapGame; $('#g2').onclick = pairs;
}

/* ---------- router ---------- */
function route() {
  const [page, id] = location.hash.slice(1).split('-');
  flipKeys = null; sheet.onclose = null; closeSheet();
  ({home, new: add, p: () => profile(id), flip, games, match}[page] || home)();
  const tab = ['new','flip','games','match'].includes(page) ? page : 'home';
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  scrollTo(0, 0);
}
// Tapping the tab you are already on restarts that screen.
$$('nav a').forEach(a => a.onclick = () => { if (location.hash === a.hash) route(); });
addEventListener('hashchange', route);
load().then(route);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
