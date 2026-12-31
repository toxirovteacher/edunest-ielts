/* Lenta (16.12.2026, plan docs/superpowers/plans/2026-12-16-ielts-lenta.md Tasks 6–8, IELTS - WORK - JS): the hidden feed page /lenta/.
   Signed out: "Avval kiring" + the site's sign-in. Signed in: two tabs.
   - Lenta (#lnFeed): ifeed, newest first, 20 a page, more when the end comes into view (before = the last post's time). Videos (ivid,
     the sign-in in the address: a <video> sends no headers) play only while ≥ 60 % visible, one at a time, muted until a tap; a double
     tap likes. ❤️ changes at once and goes back if the server says no. 💬 (videos only) opens the sheet: icoms, icom, its errors in Uzbek.
     Kun savoli: its test opened with the IELTS key (GET ime) like the test player, only question q shown, ikun, then right / wrong, the
     right answers and the streak. The goal, win, race and new-test cards (short names only, as the server sends them).
   - Mashq (#lnMashq): one Reading question a screen (swipe, or ↑↓), checked here, nothing sent or saved.
   The markup's look (lenta.css, index.html) is IELTS - DESIGN - CSS's; this file only builds the cards and switches their states. */
const CLOUD_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
/* the Reading tests for Mashq: build.py fills it (the Reading test ids, TESTS order, no r9; empty: the tests the feed names) */
const LN_TESTS=['r1','r2','r3','r4','r5','r6','r7','r8','r10','rp1','rp2','rp3','rp4','rp5','rp6','rp7','rp8','rp9','rp10','rp11','rp12','rp13','rp14','rp15','rp16','rp17','rp18','rp19','rp20','rp21','rp22','rp23','rp24','rp25','rp26','r27','rp28','rp29','rp30'];
(function () {
  const app = document.getElementById('app');
  let S = null; try { S = JSON.parse(localStorage.getItem('edunest_ielts:session') || 'null'); } catch (e) {}
  if (!S || !S.uid || !S.t) { app.innerHTML = '<div class="ln-box" id="lnOut"><h2>Avval kiring</h2><p>Lentani ko‘rish uchun saytga kiring.</p><a class="ln-btn" href="../#/login">Kirish</a></div>'; return; }

  /* ---------- small helpers ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const SK = { listening: 'Listening', reading: 'Reading' };
  const bandTx = b => { const v = +b; return isFinite(v) ? (v % 1 ? v.toFixed(1) : String(v)) : ''; };
  /* "Malika Xatoyeva" → "Malika X." (the server's shortName) */
  const shortName = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return w.length ? w[0] + (w[1] ? ' ' + w[1].charAt(0).toUpperCase() + '.' : '') : 'O‘quvchi'; };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/(\d)\s*[.:]\s*(?=\d)/g, '$1d').replace(/[^a-z0-9]/g, '');
  const sign = o => Object.assign({ id: S.uid, t: S.t }, o);
  const get = (action, o) => fetch(CLOUD_URL + '?' + new URLSearchParams(sign(Object.assign({ action }, o)))).then(r => r.json());
  const post = (action, o) => fetch(CLOUD_URL, { method: 'POST', body: JSON.stringify(sign(Object.assign({ action }, o))) }).then(r => r.json());
  const numPid = p => /^\d+$/.test(String(p));
  const ivid = pid => CLOUD_URL + '?' + new URLSearchParams({ action: 'ivid', p: pid, id: S.uid, t: S.t });

  /* ---------- the test files (shared/crypt.js's way: "EDN1" + salt + iv + AES-GCM, PBKDF2-SHA256 150 000 rounds from ik) ---------- */
  let ikP = null;
  const ik = () => ikP || (ikP = get('ime').then(r => { if (!r || !r.ok || !r.ik) { ikP = null; throw new Error('ik'); } return r.ik; }));
  async function decrypt(buf, key) {
    if (String.fromCharCode(...buf.slice(0, 4)) !== 'EDN1') throw new Error('bad');
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: buf.slice(4, 20), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(20, 32) }, k, buf.slice(32)));
  }
  const DOCS = {};
  const loadDoc = id => DOCS[id] || (DOCS[id] = (async () => {
    const r = await fetch('../ielts-' + id + '.bin', { cache: 'no-cache' }); if (!r.ok) throw new Error('net');
    return JSON.parse(new TextDecoder().decode(await decrypt(new Uint8Array(await r.arrayBuffer()), await ik())));
  })().catch(e => { delete DOCS[id]; throw e; }));

  /* ---------- one question out of a test: its group's instructions (and a list of headings / options), then the question itself; the
     other questions' boxes left out. {html, kind:'radio'|'text'|'select'} or null ("Choose TWO/THREE" sets are never asked) ---------- */
  function oneQ(doc, q) {
    const part = (doc.parts || []).find(p => q >= p.from && q <= p.to); if (!part) return null;
    if ((doc.groups || []).some(g => g.q.includes(q))) return null;
    const box = document.createElement('div'); box.innerHTML = part.questions;
    const hit = box.querySelector(`[data-k="q"][data-n="${q}"]`) || box.querySelector(`[data-k="row"][data-q="${q}"]`);
    const ctl = box.querySelector(`[name="q${q}"], select[data-q="${q}"], input[data-q="${q}"], textarea[data-q="${q}"]`);
    if (!hit && !ctl) return null;
    const own = hit || ctl.closest('li, p, tr, dd, [data-k="row"]') || ctl.parentElement;
    const grp = own.closest('[data-k="group"]');
    const out = document.createElement('div');
    if (grp) for (const ch of grp.children) {
      if (ch.contains(own)) break;
      if (!ch.querySelector('input, select, textarea')) out.appendChild(ch.cloneNode(true));
    }
    const mine = own.cloneNode(true);
    /* a row of a table (matching: a letter in every column): the table's heading row goes with it */
    if (own.tagName === 'TR') { const tb = own.closest('table'), t2 = document.createElement('table'); t2.className = tb.className;
      const hr = tb.querySelector('thead tr') || [...tb.rows].find(r => r !== own && r.querySelector('th'));
      const body = document.createElement('tbody'); if (hr) body.appendChild(hr.cloneNode(true)); body.appendChild(mine); t2.appendChild(body); out.appendChild(t2); }
    else out.appendChild(mine);
    /* other questions' boxes in the same piece become a blank line */
    for (const e of [...mine.querySelectorAll('input, select, textarea')]) {
      const n = e.getAttribute('data-q') || String(e.getAttribute('name') || '').replace(/^q/, '');
      if (String(n) !== String(q)) { const s = document.createElement('span'); s.className = 'ln-gap'; s.textContent = '______'; e.replaceWith(s); }
    }
    const c = mine.querySelector('input, select, textarea'); if (!c) return null;
    const kind = c.tagName === 'SELECT' ? 'select' : c.type === 'radio' ? 'radio' : 'text';
    $$('input[type=radio]', mine).forEach(i => { i.name = 'lnq' + q + '_' + Math.random().toString(36).slice(2, 7); });
    return { html: out.innerHTML, kind, passage: part.passage || '', title: part.title || '' };
  }
  /* the answer given in a question block */
  function ansOf(el, kind) {
    if (kind === 'radio') { const r = $('input[type=radio]:checked', el); return r ? r.value : ''; }
    const c = $(kind === 'select' ? 'select' : 'input[type=text], textarea', el); return c ? String(c.value || '').trim() : '';
  }
  /* the question block + the passage to open + the button (shared by Kun savoli and Mashq) */
  function qBlock(Q, btn) {
    return `<details class="ln-pass"><summary>Matnni o‘qish</summary><div class="ln-pass-t">${Q.passage}</div></details>`
      + `<div class="ln-kq">${Q.html}</div><button class="ln-btn ln-kgo" type="button" disabled>${btn}</button>`;
  }
  function armQ(box, Q, onGo) {
    const kq = $('.ln-kq', box), go = $('.ln-kgo', box);
    const upd = () => { go.disabled = ansOf(kq, Q.kind) === ''; };
    kq.addEventListener('input', upd); kq.addEventListener('change', upd);
    go.addEventListener('click', () => { const a = ansOf(kq, Q.kind); if (a !== '') onGo(a); });
  }
  const lockQ = box => { $$('.ln-kq input, .ln-kq select, .ln-kq textarea', box).forEach(e => { e.disabled = true; }); const g = $('.ln-kgo', box); if (g) g.disabled = true; };
  const resHTML = (right, keys) => `<div class="ln-kres" role="status"><b>${right ? '✓ To‘g‘ri' : '✗ Noto‘g‘ri'}</b>`
    + `<span>To‘g‘ri javob: ${esc((keys || []).join(' / '))}</span></div>`;

  /* ---------- the page ---------- */
  app.innerHTML = '<nav class="ln-tabs" role="tablist" aria-label="Lenta">'
    + '<button type="button" role="tab" data-tab="feed" aria-selected="true" aria-controls="lnFeed">Lenta</button>'
    + '<button type="button" role="tab" data-tab="mashq" aria-selected="false" aria-controls="lnMashq">Mashq</button></nav>'
    + '<div id="lnFeed" class="ln-feed" role="tabpanel"><p class="ln-load">Lenta yuklanmoqda…</p></div>'
    + '<div id="lnMashq" class="ln-mq" role="tabpanel" hidden data-i="0"></div>'
    + '<div id="lnSheet" class="ln-sheet" role="dialog" aria-modal="true" aria-label="Izohlar" hidden><div class="ln-sh-box">'
    + '<div class="ln-sh-top"><b>Izohlar</b><button type="button" class="ln-sh-x" aria-label="Yopish">×</button></div>'
    + '<ul class="ln-sh-list"></ul><p class="ln-sh-err" role="alert"></p>'
    + '<div class="ln-sh-form"><textarea maxlength="200" rows="2" placeholder="Izoh yozing…" aria-label="Izoh"></textarea>'
    + '<span class="ln-sh-n">0/200</span><button type="button" class="ln-btn ln-sh-send">Yuborish</button></div></div></div>';
  const feed = $('#lnFeed'), mq = $('#lnMashq'), sheet = $('#lnSheet');
  const ME = { streak: 0 };
  let more = false, busy = false, last = 0, TAB = 'feed';
  const POSTS = {};

  /* ---------- the cards ---------- */
  const likeBtn = p => numPid(p.pid) ? `<button type="button" class="ln-like" aria-pressed="${p.liked ? 'true' : 'false'}" aria-label="Yoqdi"><span aria-hidden="true">❤️</span> <b>${+p.likes || 0}</b></button>` : '';
  const comBtn = p => p.kind === 'video' ? `<button type="button" class="ln-comb" aria-label="Izohlar"><span aria-hidden="true">💬</span> <b>${+p.ncom || 0}</b></button>` : '';
  const acts = p => (numPid(p.pid) ? `<div class="ln-acts">${likeBtn(p)}${comBtn(p)}</div>` : '');
  const cap = p => p.cap ? `<p class="ln-cap">${esc(p.cap)}</p>` : '';
  function cardHTML(p) {
    const k = p.kind, open = `<article class="ln-card ln-${esc(k)}" data-kind="${esc(k)}" data-pid="${esc(p.pid)}">`;
    if (k === 'video') {
      const ar = +p.w > 0 && +p.h > 0 ? ` style="aspect-ratio:${+p.w}/${+p.h}"` : '';
      return open + `<div class="ln-media"><video data-pid="${esc(p.pid)}" src="${esc(ivid(p.pid))}" muted playsinline preload="none"${ar}></video>`
        + `<button type="button" class="ln-mute" aria-pressed="false" aria-label="Ovozni yoqish"><span aria-hidden="true">🔇</span></button><button type="button" class="ln-again" aria-label="Videoni ko‘rish"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.2v15.6L19.8 12z"/></svg></button><span class="ln-heart" aria-hidden="true">❤️</span></div>`
        + cap(p) + acts(p) + '</article>';
    }
    if (k === 'kun') return open + `<p class="ln-kick">🔥 Kun savoli</p><p class="ln-streak">🔥 ${+ME.streak || 0} kun</p>`
      + (p.done ? `<p class="ln-kdone">Bugungi savolga javob berdingiz${p.right === true ? ' ✓' : p.right === false ? '' : ''}</p><p class="ln-ksub">Ertaga yangi savol</p>`
        : `<div class="ln-kbody"><p class="ln-load">Savol yuklanmoqda…</p></div>`) + '</article>';
    if (k === 'goal') return open + `<p class="ln-kick">📈 Maqsad</p><h3 class="ln-h">${esc(bandTx(p.goal))} gacha yana ${+p.gap || 0} ta to‘g‘ri javob</h3>`
      + `<p class="ln-ksub">${esc(SK[p.skill] || '')} · 40 savollik test</p></article>`;
    if (k === 'win') return open + `<p class="ln-kick">🏆 G‘alaba</p><h3 class="ln-h">${esc(p.n)} ${esc(SK[p.skill] || '')}’da Band ${esc(bandTx(p.band))} oldi</h3>` + cap(p) + acts(p) + '</article>';
    if (k === 'race') return open + `<p class="ln-kick">🏁 Haftaning eng yaxshilari</p><ol class="ln-top">`
      + (p.top || []).slice(0, 3).map(r => `<li><b>${esc(r.n)}</b> <span>${+r.w || 0} km</span></li>`).join('') + '</ol>' + cap(p) + acts(p) + '</article>';
    if (k === 'test') return open + `<p class="ln-kick">🆕 Yangi test</p><h3 class="ln-h">${esc(p.title || p.test)}</h3>` + cap(p)
      + `<a class="ln-btn ln-go" href="../test.html#${encodeURIComponent(p.test)}">Boshlash</a>` + acts(p) + '</article>';
    return '';
  }

  /* ---------- videos: ≥ 60 % visible plays, one at a time; a tap = sound, a double tap = ❤️ ----------
     28.12.2026: a video plays three times, then it rests with ▶ in the middle, and a tap plays it three times more: on some phones every repeat is one more download, out of the student's internet and out of
     what all videos together may use in a month (api-ielts, fbot.ts VMAX). The same ▶ stands there when the phone lets no video start by itself (an iPhone saving its battery) and when a video did not come. */
  const SEEN = new Map(), PLAYS = 3; let playing = null, sound = false, left = 0;
  const vio = new IntersectionObserver(es => { for (const e of es) SEEN.set(e.target, e.intersectionRatio); pick(); }, { threshold: [0, 0.25, 0.5, 0.6, 0.75, 1] });
  function pick() {
    let best = null, br = 0;
    if (TAB === 'feed' && !document.hidden) for (const [v, r] of SEEN) if (v.isConnected && r >= 0.6 && r > br) { best = v; br = r; }
    if (best === playing) return;
    if (playing) try { playing.pause(); } catch (e) {}
    playing = best;
    if (best) { best.muted = !sound; markMute(best); start(best); }
  }
  const rest = (v, on) => v.closest('.ln-media').classList.toggle('rest', on);
  function start(v) { left = PLAYS; play(v); }
  function play(v) {
    rest(v, false); if (v.error) v.load();
    let r; try { r = v.play(); } catch (e) {}
    if (r && r.catch) r.catch(() => { if (v !== playing || !v.paused) return;
      if (!v.muted) { v.muted = true; markMute(v); play(v); } else rest(v, true); });   /* an iPhone starts a video with sound only at a tap: then without sound */
  }
  function again(v) { if (v === playing) start(v); else { SEEN.set(v, 1); pick(); } }
  feed.addEventListener('ended', e => { const v = e.target; if (v !== playing) return; if (--left > 0) play(v); else rest(v, true); }, true);
  feed.addEventListener('error', e => { if (e.target === playing) rest(e.target, true); }, true);
  function markMute(v) { const b = $('.ln-mute', v.closest('.ln-card')); if (!b) return; b.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
    b.setAttribute('aria-label', v.muted ? 'Ovozni yoqish' : 'Ovozni o‘chirish'); b.firstElementChild.textContent = v.muted ? '🔇' : '🔊'; }
  function toggleSound(v) { sound = v.muted; v.muted = !sound; markMute(v); if (v !== playing && !v.muted) { SEEN.set(v, 1); pick(); } }
  document.addEventListener('visibilitychange', pick);

  /* ---------- ❤️ ---------- */
  function setLike(card, on) {
    const p = POSTS[card.dataset.pid], b = $('.ln-like', card); if (!p || !b || !!p.liked === on) return;
    const was = { liked: !!p.liked, likes: +p.likes || 0 };
    p.liked = on; p.likes = Math.max(0, was.likes + (on ? 1 : -1)); drawLike(card);
    post('ilike', { post: p.pid, on }).then(r => { if (!r || !r.ok) throw 0; if (p.liked === on) { p.likes = +r.likes; drawLike(card); } })
      .catch(() => { if (p.liked === on) { p.liked = was.liked; p.likes = was.likes; drawLike(card); } });
  }
  function drawLike(card) { const p = POSTS[card.dataset.pid], b = $('.ln-like', card); if (!p || !b) return; b.setAttribute('aria-pressed', p.liked ? 'true' : 'false'); $('b', b).textContent = +p.likes || 0; }
  function burst(card) { const h = $('.ln-heart', card); if (!h) return; h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }

  let tapT = 0;
  feed.addEventListener('click', e => {
    const card = e.target.closest('.ln-card'); if (!card) return;
    if (e.target.closest('.ln-like')) { const p = POSTS[card.dataset.pid]; if (p) setLike(card, !p.liked); return; }
    if (e.target.closest('.ln-comb')) { openSheet(card); return; }
    if (e.target.closest('.ln-mute')) { const v = $('video', card); if (v) toggleSound(v); return; }
    if (e.target.closest('.ln-again')) { again($('video', card)); return; }
    const v = e.target.closest('video');
    if (v && v.closest('.rest')) { again(v); return; }
    if (v) { clearTimeout(tapT); tapT = setTimeout(() => toggleSound(v), 260); }
  });
  feed.addEventListener('dblclick', e => {
    const v = e.target.closest('.ln-media'), card = v && v.closest('.ln-card'); if (!card) return;
    clearTimeout(tapT); e.preventDefault(); burst(card); setLike(card, true);
  });

  /* ---------- the comment sheet ---------- */
  let shCard = null, shOpener = null;
  const ERR = { words: 'Bu so‘z mumkin emas', limit: 'Bugun 10 ta izoh yozdingiz', long: '200 belgidan oshmasin', empty: 'Izoh bo‘sh' };
  const ta = $('textarea', sheet), shN = $('.ln-sh-n', sheet), shErr = $('.ln-sh-err', sheet), shList = $('.ln-sh-list', sheet), shSend = $('.ln-sh-send', sheet);
  const liHTML = c => `<li${c.me ? ' class="me"' : ''}><b>${esc(c.n)}</b> <span>${esc(c.text)}</span></li>`;
  function openSheet(card) {
    shCard = card; shOpener = document.activeElement; shList.innerHTML = '<li class="ln-load">Yuklanmoqda…</li>'; shErr.textContent = ''; ta.value = ''; shN.textContent = '0/200';
    sheet.hidden = false; document.body.classList.add('ln-sheet-open'); ta.focus({ preventScroll: true });
    const pid = card.dataset.pid;
    get('icoms', { post: pid }).then(r => { if (shCard !== card) return; if (!r || !r.ok) throw 0;
      shList.innerHTML = r.list.length ? r.list.map(liHTML).join('') : '<li class="ln-none">Hali izoh yo‘q. Birinchi bo‘ling!</li>'; })
      .catch(() => { if (shCard === card) shList.innerHTML = '<li class="ln-none">Izohlar ochilmadi. Qayta urinib ko‘ring.</li>'; });
  }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; shCard = null; document.body.classList.remove('ln-sheet-open'); if (shOpener && shOpener.focus) try { shOpener.focus({ preventScroll: true }); } catch (e) {} }
  ta.addEventListener('input', () => { shN.textContent = ta.value.length + '/200'; shErr.textContent = ''; });
  shSend.addEventListener('click', () => {
    const card = shCard, text = ta.value; if (!card || shSend.disabled) return;
    if (!text.trim()) { shErr.textContent = ERR.empty; return; }
    if (text.length > 200) { shErr.textContent = ERR.long; return; }
    shSend.disabled = true;
    post('icom', { post: card.dataset.pid, text }).then(r => {
      if (!r || !r.ok) { shErr.textContent = ERR[r && r.error] || 'Yuborilmadi. Qayta urinib ko‘ring.'; return; }
      if (shCard !== card) return;
      $$('.ln-none', shList).forEach(x => x.remove());
      shList.insertAdjacentHTML('beforeend', liHTML({ n: shortName(S.name), text: text.trim().replace(/\s+/g, ' '), me: true }));
      ta.value = ''; shN.textContent = '0/200'; shErr.textContent = '';
      const p = POSTS[card.dataset.pid]; if (p) { p.ncom = (+p.ncom || 0) + 1; const b = $('.ln-comb b', card); if (b) b.textContent = p.ncom; }
    }).catch(() => { shErr.textContent = 'Internet aloqasi yo‘q. Qayta urinib ko‘ring.'; }).finally(() => { shSend.disabled = false; });
  });
  sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.ln-sh-x')) closeSheet(); });

  /* ---------- Kun savoli ---------- */
  async function kunFill(card, p) {
    const body = $('.ln-kbody', card); if (!body) return;
    let Q = null; try { Q = oneQ(await loadDoc(p.test), +p.q); } catch (e) { Q = null; }
    if (!Q) { body.innerHTML = '<p class="ln-none">Savol ochilmadi. Sahifani yangilang.</p>'; return; }
    body.innerHTML = qBlock(Q, 'Javob berish');
    armQ(body, Q, ans => {
      lockQ(body);
      post('ikun', { ans, day: String(p.pid).slice(4) }).then(async r => {
        if (r && r.ok) { ME.streak = +r.streak || ME.streak; $('.ln-streak', card).textContent = '🔥 ' + ME.streak + ' kun';
          card.classList.add(r.right ? 'is-right' : 'is-wrong'); body.insertAdjacentHTML('beforeend', resHTML(r.right, r.ans)); return; }
        if (r && r.error === 'done') { body.insertAdjacentHTML('beforeend', '<div class="ln-kres" role="status"><b>Bugungi savolga javob berdingiz</b></div>'); return; }
        if (r && r.error === 'day') {   /* 28.12.2026: the page was opened before midnight: nothing was marked, today's question takes the place of yesterday's */
          const f = await get('ifeed', {}), k = f && f.ok && (f.posts || []).find(x => x.kind === 'kun'); if (!k) throw 0;
          ME.streak = +(f.me && f.me.streak) || 0; card.insertAdjacentHTML('afterend', cardHTML(k)); const c = card.nextElementSibling, b = $('.ln-kbody', c); card.remove();
          if (b && !k.done) { b.insertAdjacentHTML('beforebegin', '<p class="ln-knew" role="status">Yangi kun boshlandi: mana bugungi savol.</p>'); kunFill(c, k); }
          c.scrollIntoView({ block: 'start' }); return;   /* its first line says why: in view, under the two bars */
        }
        throw 0;
      }).catch(() => { $$('.ln-kq input, .ln-kq select, .ln-kq textarea', body).forEach(e => { e.disabled = false; }); $('.ln-kgo', body).disabled = false;
        let x = $('.ln-kerr', body); if (!x) { body.insertAdjacentHTML('beforeend', '<p class="ln-kerr" role="alert"></p>'); x = $('.ln-kerr', body); } x.textContent = 'Yuborilmadi. Qayta urinib ko‘ring.'; });
    });
  }

  /* ---------- the feed: pages of 20, more when the end shows ---------- */
  const end = document.createElement('div'); end.className = 'ln-more'; end.setAttribute('aria-hidden', 'true');
  const mio = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) page(); }, { rootMargin: '400px 0px' });
  async function page() {
    if (busy || (last && !more)) return; busy = true;
    try {
      const r = await get('ifeed', last ? { before: last } : {});
      if (!r || !r.ok) throw new Error(r && r.error || 'feed');
      const first = !last;
      if (first) { ME.streak = +(r.me && r.me.streak) || 0; feed.innerHTML = ''; }
      const add = (r.posts || []).filter(p => p && !POSTS[p.pid]);
      add.forEach(p => { POSTS[p.pid] = p; });
      feed.insertAdjacentHTML('beforeend', add.map(cardHTML).join(''));
      if (first && !add.length) feed.innerHTML = '<p class="ln-none ln-empty">Hozircha post yo‘q</p>';
      add.forEach(p => { const c = feed.querySelector(`.ln-card[data-pid="${CSS.escape(String(p.pid))}"]`); if (!c) return;
        const v = $('video', c); if (v) vio.observe(v);
        if (p.kind === 'kun' && !p.done) kunFill(c, p); });
      const real = (r.posts || []).filter(p => numPid(p.pid));
      if (real.length) last = Math.min(...real.map(p => +p.at)); else if (first) last = -1;
      more = !!r.more && real.length > 0;
      feed.appendChild(end); if (more) { mio.unobserve(end); mio.observe(end); } else mio.unobserve(end);
      if (first) mqTests(r.posts || []);
    } catch (e) {
      if (!last) feed.innerHTML = e && e.message === 'auth' ? '<div class="ln-box"><h2>Qaytadan kiring</h2><a class="ln-btn" href="../#/login">Kirish</a></div>'
        : '<div class="ln-box"><p>Lenta ochilmadi. Internetni tekshirib, sahifani yangilang.</p></div>';
    } finally { busy = false; }
  }

  /* ---------- Mashq: one question a screen ---------- */
  let MQT = [], mqN = 0, mqStarted = false, mqI = 0, mqBusy = false, mqLock = 0;
  const MQR = new Map();
  function mqTests(posts) {
    const fromFeed = posts.filter(p => (p.kind === 'kun' || p.kind === 'test') && /^r/.test(String(p.test))).map(p => String(p.test));
    MQT = [...new Set((LN_TESTS.length ? LN_TESTS : fromFeed).map(String).filter(id => /^r/.test(id)))];
  }
  /* a swipe: the screen most in view becomes the current one (the current one stays while it is as much in view as any other); not for
     a moment after the arrow keys, while their scroll runs */
  const mio2 = new IntersectionObserver(es => {
    for (const e of es) MQR.set(e.target, e.intersectionRatio);
    if (Date.now() < mqLock) return;
    const L = $$('.ln-mq-s', mq); let top = 0; for (const s of L) top = Math.max(top, MQR.get(s) || 0);
    if (top < 0.6) return;
    if ((MQR.get(L[mqI]) || 0) >= top) return;
    const i = L.findIndex(s => (MQR.get(s) || 0) >= top); if (i >= 0) mqOn(i, false);
  }, { threshold: [0, 0.6, 1] });
  function mqOn(i, scroll) {
    const L = $$('.ln-mq-s', mq); if (!L[i]) return;
    mqI = i; mq.dataset.i = String(i); L.forEach((s, k) => s.classList.toggle('on', k === i));
    if (scroll) L[i].scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (L.length - i <= 2) mqAdd(3);
  }
  async function mqOne() {
    for (let tries = 0; tries < 12 && MQT.length; tries++) {
      const id = MQT[Math.floor(Math.random() * MQT.length)];
      let d = null; try { d = await loadDoc(id); } catch (e) { if (e && e.message === 'net') MQT = MQT.filter(x => x !== id); continue; }   /* a file that does not open: not asked again */
      const N = d.parts[d.parts.length - 1].to, q = 1 + Math.floor(Math.random() * N), Q = oneQ(d, q); if (Q) return { id, q, Q, keys: d.answers[q] || [] };
    }
    return null;
  }
  async function mqAdd(n) {
    if (mqBusy) return; mqBusy = true;
    try {
      for (let k = 0; k < n; k++) {
        const x = await mqOne(); if (!x) break;
        const s = document.createElement('section'); s.className = 'ln-mq-s'; s.dataset.test = x.id; s.dataset.q = String(x.q);
        s.setAttribute('aria-label', 'Savol ' + (++mqN));
        s.innerHTML = `<p class="ln-kick">Mashq · ${mqN}</p>` + qBlock(x.Q, 'Tekshirish');
        armQ(s, x.Q, ans => { lockQ(s); const ok = x.keys.some(a => norm(a) === norm(ans)); s.classList.add(ok ? 'is-right' : 'is-wrong'); s.insertAdjacentHTML('beforeend', resHTML(ok, x.keys)); });
        mq.appendChild(s); mio2.observe(s);
      }
      if (!$('.ln-mq-s', mq)) mq.innerHTML = '<p class="ln-none">Mashq savollari ochilmadi. Sahifani yangilang.</p>';
      else if (!$('.ln-mq-s.on', mq)) mqOn(0, false);
    } finally { mqBusy = false; }
  }
  function setTab(tab) {
    TAB = tab;
    $$('.ln-tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'));
    feed.hidden = tab !== 'feed'; mq.hidden = tab !== 'mashq';
    if (tab !== 'feed') closeSheet();
    pick();
    if (tab === 'mashq' && !mqStarted) { mqStarted = true; mq.innerHTML = ''; mqAdd(3); }
  }
  $('.ln-tabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) setTab(b.dataset.tab); });

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !sheet.hidden) { closeSheet(); return; }
    if (TAB !== 'mashq' || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'radio') return;
    e.preventDefault(); mqLock = Date.now() + 900; mqOn(Math.max(0, mqI + (e.key === 'ArrowDown' ? 1 : -1)), true);
  });

  page();
})();
