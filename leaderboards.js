/* Leaderboards page — reads HOME_LB_BOARDS / GAMES_DB / getPersonalBest from site.js */
(function () {
  'use strict';
  const tabsEl = document.getElementById('lbp-tabs');
  const panel = document.getElementById('lbp-panel');
  if (!tabsEl || !panel || typeof HOME_LB_BOARDS === 'undefined') return;

  const boards = HOME_LB_BOARDS.slice();
  let current = (location.hash || '').slice(1);
  if (!boards.find((b) => b.gid === current)) current = boards[0].gid;
  const cache = {};

  function myName() {
    try { return String(JSON.parse(localStorage.getItem('nk_player_name') || '""') || '').toLowerCase(); } catch { return ''; }
  }

  function renderTabs() {
    tabsEl.innerHTML = boards.map((b) => {
      const g = GAMES_DB[b.gid];
      return `<button type="button" role="tab" class="games-chip${b.gid === current ? ' active' : ''}" data-gid="${b.gid}">${g && g.isNew ? '✨ ' : ''}${escapeHtml(b.title)}</button>`;
    }).join('');
    tabsEl.querySelectorAll('.games-chip').forEach((el) => el.addEventListener('click', () => {
      current = el.dataset.gid;
      history.replaceState(null, '', '#' + current);
      renderTabs(); load();
    }));
  }

  async function fetchBoard(b) {
    const db = window.__NK_FB_DB;
    if (!db || typeof firebase === 'undefined' || !firebase.firestore) throw new Error('offline');
    const snap = await db.collection(b.col).orderBy('score', 'desc').limit(200).get();
    const best = new Map();
    snap.docs.forEach((d) => {
      const r = d.data();
      const name = String(r.name || 'Player').trim().slice(0, 24) || 'Player';
      const k = name.toLowerCase();
      const sc = Math.floor(Number(r.score) || 0);
      if (!best.has(k) || sc > best.get(k).score) best.set(k, { name, score: sc, text: String(r.text || '').slice(0, 40) });
    });
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 50);
  }

  async function load() {
    const b = boards.find((x) => x.gid === current);
    const g = GAMES_DB[b.gid] || {};
    panel.innerHTML = `<div class="lbp-head">
        <img src="${g.img || ''}" alt="" width="160" height="90">
        <div><h2>${escapeHtml(b.title)}</h2><p>${escapeHtml(g.pitch || '')}</p></div>
        <a class="btn btn-hero-primary" href="${b.href}" onclick="trackPlay('${b.gid}')">▶ Play</a>
      </div><p class="home-lb-loading">Loading scores…</p>`;
    let rows;
    try {
      rows = cache[b.gid] || (cache[b.gid] = await fetchBoard(b));
    } catch (e) {
      panel.querySelector('.home-lb-loading').outerHTML = '<p class="home-lb-off">Leaderboards load when you’re online with Firebase. Every game still runs instantly.</p>';
      return;
    }
    if (b.gid !== current) return;
    const me = myName();
    const pb = getPersonalBest(b.gid);
    const myIdx = rows.findIndex((r) => r.name.toLowerCase() === me);
    let youLine = '';
    if (pb > 0) {
      const wouldRank = rows.filter((r) => r.score > pb).length + 1;
      youLine = `<p class="lbp-you">Your best on this device: <strong>${b.unit(pb)}</strong>${wouldRank <= 50 ? ` — that’s good for <strong>#${wouldRank}</strong>` : ''}${myIdx >= 0 ? ` · you’re listed at <strong>#${myIdx + 1}</strong>` : ''}.</p>`;
    } else youLine = '<p class="lbp-you">No personal best yet — one run puts you on the board.</p>';

    const podium = rows.slice(0, 3);
    const order = [1, 0, 2].filter((i) => podium[i]);
    const podiumHtml = podium.length ? `<div class="lbp-podium">${order.map((i) => {
      const r = podium[i];
      return `<div class="lbp-stand lbp-s${i + 1}${r.name.toLowerCase() === me ? ' me' : ''}"><span class="lbp-medal">${['🥇', '🥈', '🥉'][i]}</span><b>${escapeHtml(r.name)}</b><em>${b.unit(r.score)}</em></div>`;
    }).join('')}</div>` : '<p class="home-lb-empty">No scores yet — <strong>you’re #1</strong> waiting to happen.</p>';

    const list = rows.slice(3).map((r, i) => `<li class="${r.name.toLowerCase() === me ? 'me' : ''}"><span class="lbp-rk">${i + 4}</span><span class="lbp-nm">${escapeHtml(r.name)}${r.text ? `<small>${escapeHtml(r.text)}</small>` : ''}</span><span class="lbp-sc">${b.unit(r.score)}</span></li>`).join('');
    panel.querySelector('.home-lb-loading').outerHTML = youLine + podiumHtml + (list ? `<ol class="lbp-list">${list}</ol>` : '');
    const up = document.getElementById('lbp-updated');
    if (up) up.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  renderTabs();
  // wait a tick so firebase-config has initialised
  setTimeout(load, 50);
  setInterval(() => { delete cache[current]; load(); }, 90000);
})();
