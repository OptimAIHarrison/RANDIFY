'use strict';
const MAX = 10;
const KINDS = ['Favourite','Best','Worst','Interesting','Funniest','Weirdest','Secret','Go-to'];
const TOPICS = ['habit','trait','food','drink','memory','song','movie','place','saying','hobby','talent','pet peeve','snack','holiday','fear','dream'];
const READY = ['Always says','You can find them','Their superpower is','We first met','Never leaves home without','Gets way too excited about','Coffee order','Birthday','Works as','Ask them about'];

/* ---------- storage (IndexedDB, stays in this browser) ---------- */
const blank = () => ({people:[], kinds:[], topics:[], prompts:[], best:{}});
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
    if (saved) data = clean(saved);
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
  return {
    people: list(raw && raw.people).filter(p => p && str(p.name)).map(p => ({
      id: uid(), name: str(p.name), demo: !!p.demo,
      photos: list(p.photos).filter(safeSrc),
      facements: list(p.facements).filter(f => f && str(f.label) && str(f.answer)).slice(0, MAX).map(f => ({label: str(f.label), answer: str(f.answer)}))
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
function home() {
  const demo = data.people.some(p => p.demo);
  app.innerHTML = `
  <div class="row center"><a class="btn pink" href="#new">+ New Facecard</a></div>
  ${data.people.length ? `<div class="grid">${data.people.map((p, i) => `
    <a class="btn tile ${['sky','pink','mint','sun'][i % 4]}" href="#edit/${p.id}">
      ${avatar(p)}<div>${esc(p.name)}</div><small>${p.facements.length} Facement${p.facements.length === 1 ? '' : 's'}</small></a>`).join('')}</div>`
  : `<div class="panel center"><h2>No Facecards yet</h2><p>Add your first person, or try some made-up examples to see how it all works.</p><button class="sun" id="demo">Load examples</button></div>`}
  <div class="panel"><h3>Backup</h3><p>Facecards are saved only in this browser. Download a backup to keep them safe or move devices.</p>
    <div class="row"><button class="small" id="export">Download backup</button><label class="btn small" for="import">Restore backup</label><input type="file" id="import" accept=".json" hidden>
    ${demo ? '<button class="small" id="nodemo">Remove examples</button>' : ''}</div></div>`;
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
  const face = (bg, mouth) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><circle cx="50" cy="54" r="32" fill="#fff"/><circle cx="39" cy="47" r="5" fill="#2a1457"/><circle cx="61" cy="47" r="5" fill="#2a1457"/><path d="${mouth}" stroke="#2a1457" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`);
  const make = (name, bg, mouth, pairs) => ({id: uid(), name, demo: true, photos: [face(bg, mouth)], facements: pairs.map(([label, answer]) => ({label, answer}))});
  return [
    make('Pip (example)', '#ff4fa3', 'M37 64 Q50 76 63 64', [['Favourite food','mushroom dumplings'],['Worst habit','humming during films'],['Go-to drink','iced chai']]),
    make('Juno (example)', '#46c8ff', 'M38 68 L62 68', [['Favourite food','mango sticky rice'],['Best trait','remembers every birthday'],['Interesting memory','got lost inside a hedge maze']]),
    make('Bo (example)', '#3ee6b0', 'M40 66 Q50 72 62 62', [['Favourite food','cheese toasties'],['Weirdest habit','alphabetising the spice rack'],['Go-to drink','ginger beer']])
  ];
}

/* ---------- editor ---------- */
let draft = null, kind = '';
function edit(id) {
  const found = data.people.find(p => p.id === id);
  if (id && !found) { location.hash = 'home'; return; }
  draft = found ? JSON.parse(JSON.stringify(found)) : {id: uid(), name:'', photos:[], facements:[]};
  kind = 'Favourite';
  app.innerHTML = `
  <h1>${found ? 'Edit Facecard' : 'New Facecard'}</h1>
  <div class="panel"><label for="name">Name</label><input id="name" maxlength="60" value="${esc(draft.name)}">
    <label for="file">Upload photos</label><input type="file" id="file" accept="image/*" multiple>
    <label for="url">Or add a photo from a web address</label>
    <div class="row"><input id="url" type="url" placeholder="https://…"><button class="small sky" id="addurl">Add photo</button></div>
    <div class="thumbs" id="thumbs"></div></div>
  <div class="panel"><h2>Facements <span id="count"></span></h2>
    <h3>1. Pick a flavour</h3><div class="row" id="kinds"></div>
    <div class="row"><input id="newkind" maxlength="30" aria-label="Your own flavour" placeholder="Your own flavour"><button class="small" id="addkind">Add flavour</button></div>
    <h3>2. Tap a topic to add it</h3><div class="row" id="topics"></div>
    <div class="row"><input id="newtopic" maxlength="40" aria-label="Your own topic" placeholder="Your own topic"><button class="small" id="addtopic">Add topic</button></div>
    <h3>Or use a ready-made prompt</h3><div class="row" id="ready"></div>
    <div class="row"><input id="newprompt" maxlength="120" aria-label="Your own prompt" placeholder="Write your own prompt"><button class="small" id="addprompt">Add prompt</button></div>
    <h3>3. Fill in the answers</h3><div id="list"></div></div>
  <div class="row center"><button class="mint" id="save">Save Facecard</button><a class="btn" href="#home">Cancel</a>
    ${found ? '<button class="small pink" id="del">Delete</button>' : ''}</div>`;
  $('#name').oninput = e => draft.name = e.target.value;
  $('#file').onchange = async e => {
    for (const file of e.target.files) {
      try { draft.photos.push(await shrink(file)); }
      catch (err) { toast(`Could not read ${file.name}. Try a JPG or PNG.`); }
    }
    e.target.value = ''; thumbs();
  };
  $('#addurl').onclick = () => {
    const url = $('#url').value.trim();
    if (!/^https?:\/\//i.test(url)) return toast('Paste an address that starts with http or https.');
    const img = new Image(); img.referrerPolicy = 'no-referrer';
    const target = draft;
    img.onload = () => { target.photos.push(url); if (target === draft && $('#thumbs')) { $('#url').value = ''; thumbs(); } };
    img.onerror = () => toast('No image loaded from that address. Use the direct image link.');
    img.src = url;
  };
  const own = (btn, input, key, after) => {
    const go = () => {
      const v = $(input).value.trim(); if (!v) return;
      if (!data[key].includes(v)) { data[key].push(v); save(); }
      $(input).value = ''; after(v); chips();
    };
    $(btn).onclick = go;
    $(input).onkeydown = e => { if (e.key === 'Enter') go(); };
  };
  own('#addkind', '#newkind', 'kinds', v => kind = v);
  own('#addtopic', '#newtopic', 'topics', v => addFacement(label(v)));
  own('#addprompt', '#newprompt', 'prompts', v => addFacement(v));
  $('#save').onclick = () => {
    draft.name = draft.name.trim();
    if (!draft.name) { $('#name').focus(); return toast('Give this Facecard a name first.'); }
    const unfinished = draft.facements.findIndex(f => !f.answer.trim());
    if (unfinished > -1) { $$('#list input')[unfinished].focus(); return toast('Answer or remove the empty Facement.'); }
    draft.facements.forEach(f => f.answer = f.answer.trim());
    delete draft.demo;
    const i = data.people.findIndex(p => p.id === draft.id);
    if (i > -1) data.people[i] = draft; else data.people.push(draft);
    save(); location.hash = 'home'; toast('Facecard saved.');
  };
  if ($('#del')) $('#del').onclick = e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to delete'; return; }
    data.people = data.people.filter(p => p.id !== draft.id); save(); location.hash = 'home';
  };
  thumbs(); chips(); list();
}
const label = topic => kind ? `${kind} ${topic}` : topic[0].toUpperCase() + topic.slice(1);
function addFacement(text) {
  if (draft.facements.length >= MAX) return toast(`A Facecard holds up to ${MAX} Facements.`);
  if (draft.facements.some(f => f.label === text)) return toast('That one is already on this card.');
  draft.facements.push({label: text, answer: ''}); list();
  $$('#list input').at(-1).focus({preventScroll: true});
  toast(`Added "${text}". Fill in the answer below.`);
}
function chips() {
  const fill = (sel, items, onClick, pressed) => {
    const box = $(sel); box.innerHTML = '';
    items.forEach(v => {
      const b = document.createElement('button');
      b.className = 'chip small'; b.textContent = v || 'Just the topic';
      if (pressed) b.setAttribute('aria-pressed', v === pressed());
      b.onclick = () => onClick(v); box.append(b);
    });
  };
  fill('#kinds', [...KINDS, ...data.kinds, ''], v => { kind = v; chips(); }, () => kind);
  fill('#topics', [...TOPICS, ...data.topics], v => addFacement(label(v)));
  fill('#ready', [...READY, ...data.prompts], addFacement);
}
function list() {
  $('#count').textContent = `${draft.facements.length}/${MAX}`;
  $('#list').innerHTML = draft.facements.length ? draft.facements.map((f, i) => `
    <div class="facement"><div class="top"><strong>${esc(f.label)}</strong><button class="small" data-rm="${i}" aria-label="Remove ${esc(f.label)}">Remove</button></div>
    <input data-i="${i}" maxlength="200" aria-label="${esc(f.label)}" placeholder="Their answer" value="${esc(f.answer)}"></div>`).join('')
    : '<p>Nothing yet. Tap a topic or prompt above.</p>';
  $$('#list input').forEach(el => el.oninput = () => draft.facements[el.dataset.i].answer = el.value);
  $$('[data-rm]').forEach(el => el.onclick = () => { draft.facements.splice(el.dataset.rm, 1); list(); });
}
function thumbs() {
  $('#thumbs').innerHTML = draft.photos.map((src, i) => `<div class="thumb"><img src="${esc(src)}" alt="Photo ${i + 1}" referrerpolicy="no-referrer"><button class="small" data-x="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('');
  $$('[data-x]').forEach(b => b.onclick = () => { draft.photos.splice(b.dataset.x, 1); thumbs(); });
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
    <div class="face back" aria-hidden="true"><h2>${esc(p.name)}</h2>${p.facements.map(f => `<div class="facement"><strong>${esc(f.label)}</strong><div>${esc(f.answer)}</div></div>`).join('') || '<p>No Facements yet.</p>'}</div>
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
  const [page, id] = location.hash.slice(1).split('/');
  flipKeys = null;
  ({home, new: () => edit(), edit: () => edit(id), flip, games, match}[page] || home)();
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === (['flip','games','match'].includes(page) ? page : 'home')));
  scrollTo(0, 0);
}
// Tapping the tab you are already on restarts that screen.
$$('nav a').forEach(a => a.onclick = () => { if (location.hash === a.hash) route(); });
addEventListener('hashchange', route);
load().then(route);
