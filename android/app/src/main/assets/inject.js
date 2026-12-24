// S'executa dins la pàgina del joc, després de core.js (extret d'index.html).
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
else setup();

function setup() {
  const modal = document.getElementById('pistes');
  const table = document.getElementById('table_graella');
  const found = document.getElementById('discovered-text');
  if (!modal || !table || !found || window.paraulogicatorBack) return;

  window.paraulogicatorBack = () => {
    const dialog = document.querySelector('dialog[open]');
    if (dialog) { dialog.close(); return true; }
    const open = [...document.querySelectorAll('.modal')].find(m => getComputedStyle(m).display !== 'none');
    if (!open) return false;
    open.querySelector('.close-icon-link')?.click();
    return true;
  };

  const style = document.createElement('style');
  style.textContent = `.pl-hit{background:#ffe58a;color:#222;border-radius:4px;padding:0 3px}
    th.pl-hit{padding:0;border-radius:0} .pl-zero{opacity:.45} span.pl-zero{text-decoration:line-through}
    .pl-item{display:inline-block;margin-right:8px} #pl-status{margin:4px 0 8px}
    .pl-buttons{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:12px 0}
    .pl-button{padding:10px 22px;border:2px solid #ffd84d;border-radius:24px;background:#ffd84d;color:#222;font:600 16px 'Open Sans',sans-serif}
    .pl-button.pl-plain{background:none;color:inherit}
    #pl-words{width:min(92vw,480px);box-sizing:border-box;padding:20px;border:0;border-radius:16px;background:#fff;color:#222;line-height:1.5}
    #pl-words::backdrop{background:rgba(0,0,0,.5)} #pl-words h2{margin:0 0 8px}
    #pl-words textarea{width:100%;height:150px;box-sizing:border-box;margin:12px 0 0;padding:10px;border:1px solid #999;border-radius:8px;background:#fff;color:#222;font:16px/1.4 'Open Sans',sans-serif}
    #pl-words p:empty{display:none}`;
  document.head.append(style);

  const status = document.createElement('p');
  status.id = 'pl-status';
  table.before(status);

  // L'enllaç «Pistes» del joc baixa a mesura que creix la llista de paraules: en posem un de fix sota els controls.
  const link = document.getElementById('pistes-link');
  const controls = document.getElementById('submit-button')?.parentElement;
  if (link && controls) {
    const bar = document.createElement('div');
    bar.className = 'pl-buttons';
    const dialog = wordsDialog();
    bar.append(makeButton('Pistes', () => link.click()), makeButton('Passa paraules', () => dialog.showModal(), true));
    controls.after(bar);
  }

  let hints = null; // les pistes originals, llegides un sol cop
  let complete = false;
  // Amb el setTimeout, el joc ja ha obert la finestra i les pistes ja estan actualitzades.
  link?.addEventListener('click', () => setTimeout(() => { if (complete) confetti(); }));

  function paint(node, c) {
    node.classList.toggle('pl-hit', c.left !== c.was);
    node.classList.toggle('pl-zero', c.left === 0);
    return node;
  }

  function foundWords() {
    return savedWords() || parseWords(found.parentElement.textContent, gameRules(hints).valid).words;
  }

  function refresh() {
    if (!hints) return;
    const words = foundWords();
    const r = update(hints, words);
    const left = Math.max(0, r.total.was - words.length);
    complete = left === 0;
    status.textContent = `${left === 1 ? 'Queda 1 paraula' : `Queden ${left} paraules`} de ${r.total.was}. N'has trobat ${words.length}.`;

    const lines = [...[...r.rows].map(([l, cells]) => [...cells, r.rowTotals.get(l)]), [...r.colTotals, r.total]];
    lines.forEach((cells, y) => cells.forEach((c, x) => {
      const cell = table.rows[y + 1]?.cells[x + 1];
      if (cell) paint(cell, c).textContent = c.left;
    }));

    for (const [key] of SECTIONS) {
      const box = document.getElementById(key);
      if (!box || !r[key]?.size) continue;
      const title = document.createElement('b');
      title.className = 'pistes';
      title.textContent = TITLES[key] + ': ';
      box.replaceChildren(title, ...[...r[key]].flatMap(([k, c]) => {
        const item = document.createElement('span');
        item.className = 'pl-item';
        const value = document.createElement('span');
        value.textContent = byLength(key) ? `${c.left} de ${k} lletres` : `${k}-${c.left}`;
        item.append(paint(value, c));
        return [item, ' '];
      }));
    }
  }

  function readHints() {
    if (hints || !table.rows.length) return;
    const parsed = parseHints(modal.innerText);
    if (!parsed.grid) return;
    hints = parsed;
    refresh();
  }

  // El joc pinta les pistes el primer cop que s'obren, i la llista de paraules a cada encert.
  new MutationObserver(readHints).observe(table, { childList: true, subtree: true });
  new MutationObserver(refresh).observe(found, { childList: true });
  readHints();
}

// El joc desa les paraules tal com les compta ("emmarar"), no com les mostra ("emmarar-se").
function savedWords() {
  try {
    const saved = JSON.parse(localStorage.getItem('words_' + document.body.getAttribute('data-joc')));
    if (Array.isArray(saved)) return [...new Set(saved.map(norm))];
  } catch {}
  return null;
}

function makeButton(text, onclick, plain) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pl-button' + (plain ? ' pl-plain' : '');
  button.textContent = text;
  button.onclick = onclick;
  return button;
}

function wordsDialog() {
  const dialog = document.createElement('dialog');
  dialog.id = 'pl-words';
  dialog.innerHTML = `<h2>Passa paraules</h2>
    <p>Enganxa aquí les paraules que has trobat en un altre dispositiu.</p>
    <textarea autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Paraules"></textarea>
    <p role="status"></p><div class="pl-buttons"></div>`;
  const input = dialog.querySelector('textarea'), status = dialog.querySelector('[role=status]');
  // El joc captura el teclat de tota la pàgina (Retorn, esborrar i lletres).
  for (const type of ['keydown', 'keypress', 'keyup']) dialog.addEventListener(type, e => e.stopPropagation());
  dialog.addEventListener('close', () => { status.textContent = ''; });

  const add = makeButton('Afegeix', async () => {
    add.disabled = true;
    status.textContent = 'Afegint…';
    try {
      const { added, repeated, rejected } = await addWords(input.value);
      status.textContent = [
        added === 1 ? "S'ha afegit 1 paraula." : `S'han afegit ${added} paraules.`,
        repeated && (repeated === 1 ? '1 ja hi era.' : `${repeated} ja hi eren.`),
        rejected.length && `El joc d'avui no accepta: ${rejected.join(', ')}.`,
      ].filter(Boolean).join(' ');
      if (!rejected.length) input.value = '';
    } finally { add.disabled = false; }
  });
  const copy = makeButton('Copia les meves', async () => {
    const words = savedWords() || [];
    if (!words.length) { status.textContent = 'Encara no hi ha cap paraula.'; return; }
    try { await navigator.clipboard.writeText(words.join(', ')); }
    catch {
      const kept = input.value;
      input.value = words.join(', ');
      input.select();
      document.execCommand('copy');
      input.value = kept;
    }
    status.textContent = words.length === 1 ? 'Copiada 1 paraula.' : `Copiades ${words.length} paraules.`;
  }, true);
  dialog.querySelector('.pl-buttons').append(add, copy, makeButton('Tanca', () => dialog.close(), true));
  document.body.append(dialog);
  return dialog;
}

// Entra cada paraula com si s'hagués teclejat: el joc la valida, la desa i en suma els punts.
async function addWords(raw) {
  const box = document.getElementById('test-word'), submit = document.getElementById('submit-button');
  const result = { added: 0, repeated: 0, rejected: [] };
  const seen = new Set();
  const loggedIn = /(^|;\s*)n_token=/.test(document.cookie);

  const attempt = async word => {
    if (word.length < 3) return false;
    if (seen.has(word)) return true;
    if ((savedWords() || []).includes(word)) { seen.add(word); result.repeated++; return true; }
    box.textContent = word;
    submit.click();
    box.textContent = '';
    if (!(savedWords() || []).includes(word)) return false;
    seen.add(word);
    result.added++;
    // Amb la sessió iniciada el joc envia cada paraula al servidor: evita enviar-les totes alhora.
    if (loggedIn) await new Promise(done => setTimeout(done, 150));
    return true;
  };

  // Sense això, el joc baixaria la definició de cada paraula.
  const definitions = localStorage.getItem('def');
  localStorage.setItem('def', '');
  try {
    const { text, declared } = unwrap(raw);
    for (const entry of text.split(/[,;\n]+/).map(s => s.trim().replace(/\.$/, '')).filter(s => norm(s))) {
      if (await attempt(norm(entry)) || await attempt(norm(entry.replace(/-se$/i, '')))) continue;
      // "mama o mamà", "al dedins de", o bé paraules separades per espais.
      const failed = [];
      let any = false;
      for (const token of entry.split(/\s+/).filter(t => norm(t).length >= 3)) {
        if (await attempt(norm(token)) || await attempt(norm(token.replace(/-se$/i, '')))) any = true;
        else failed.push(token);
      }
      if (!any) result.rejected.push(entry);
      else if (declared === null) result.rejected.push(...failed);
    }
  } finally {
    if (definitions === null) localStorage.removeItem('def'); else localStorage.setItem('def', definitions);
  }
  return result;
}

function confetti() {
  if (document.getElementById('pl-confetti')) return;
  const canvas = document.createElement('canvas');
  canvas.id = 'pl-confetti';
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483647';
  document.body.append(canvas);
  const scale = window.devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const colors = ['#ffd84d', '#ec4a48', '#63bccb', '#5cb85c', '#b06fd8', '#ff914d'];
  const pieces = Array.from({ length: 220 }, (_, i) => ({
    x: Math.random() * w, y: -20 - Math.random() * h * 0.8,
    vx: (Math.random() - 0.5) * 80, vy: 220 + Math.random() * 220,
    size: 6 + Math.random() * 7, angle: Math.random() * 6.3, spin: (Math.random() - 0.5) * 10,
    color: colors[i % colors.length],
  }));
  const start = performance.now(), duration = 5000;
  requestAnimationFrame(function frame(now) {
    const t = Math.max(0, now - start) / 1000;
    if (t * 1000 >= duration) return canvas.remove();
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.min(1, (duration / 1000 - t) / 0.8);
    for (const p of pieces) {
      ctx.save();
      ctx.translate(p.x + p.vx * t + Math.sin(t * 3 + p.angle) * 15, p.y + p.vy * t);
      ctx.rotate(p.angle + p.spin * t);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  });
}
