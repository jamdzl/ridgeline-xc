// Ridgeline Cross-Country — the stable: several horses kept side by side, each with its own look,
// breed and record (rides, clear rounds, distance). The active horse lives in cfg as before.
const HKEYS = Object.keys(DEF),
  STABLE_MAX = 8,
  HNAMES = [
    'Juniper',
    'Biscuit',
    'Storm',
    'Maple',
    'Rocket',
    'Willow',
    'Pepper',
    'Shadow',
    'Clover',
    'Blaze',
    'Sundance',
    'Hazel',
    'Ranger',
    'Poppy',
    'Tinder',
    'Echo',
    'Fern',
    'Banjo',
    'Misty',
    'Outlaw',
  ];
const hOnly = c => {
  const h = {};
  for (const k of HKEYS) h[k] = Array.isArray(c[k]) ? c[k].slice() : c[k];
  return h;
};
let STABLE = null;
try {
  STABLE = JSON.parse(localStorage.getItem(RK('xc-stable')));
} catch (e) {}
if (!STABLE || !Array.isArray(STABLE.horses) || !STABLE.horses.length)
  STABLE = { horses: [Object.assign(hOnly(cfg), { id: 1, rec: { rides: 0, clear: 0, m: 0 } })], cur: 0 };
STABLE.cur = clamp(STABLE.cur | 0, 0, STABLE.horses.length - 1);
function stableSave() {
  try {
    localStorage.setItem(RK('xc-stable'), JSON.stringify(STABLE));
  } catch (e) {}
}
// called from save(): whatever the customize screen changed belongs to the current horse
function stableSync() {
  const h = STABLE.horses[STABLE.cur];
  Object.assign(h, hOnly(cfg));
  stableSave();
}
function stableSelect(i) {
  if (i === STABLE.cur || !STABLE.horses[i] || shaping) return;
  stableSync();
  STABLE.cur = i;
  const h = STABLE.horses[i],
    nb = h.breed !== cfg.breed;
  Object.assign(cfg, hOnly(Object.assign({}, DEF, h)));
  if (!BREEDS[cfg.breed]) cfg.breed = 'thoroughbred';
  save();
  if (nb) {
    shaping = true;
    $('#menuHorse').textContent = 'Saddling ' + (cfg.name || 'your horse') + '…';
    setTimeout(() => {
      rebuildHorse();
      shaping = false;
      refreshMenu();
    }, 30);
  } else {
    paintHorse(horse, cfg);
    refreshMenu();
  }
}
function stableNew() {
  if (STABLE.horses.length >= STABLE_MAX) return;
  stableSync();
  const pick = o => {
    const k = Object.keys(o);
    return k[Math.floor(Math.random() * k.length)];
  };
  const used = new Set(STABLE.horses.map(h => h.name)),
    name = HNAMES.filter(n => !used.has(n))[Math.floor(Math.random() * 12)] || 'Horse ' + (STABLE.horses.length + 1);
  const h = {
    breed: pick(BREEDS),
    name,
    coat: pick(COATS),
    pattern: Math.random() < 0.5 ? 'solid' : pick(PATTERNS),
    face: pick(FACES),
    legs: [0, 0, 0, 0].map(() => (Math.random() < 0.5 ? 0 : 1 + Math.floor(Math.random() * 3))),
    hair: 'auto',
    seed: Math.floor(Math.random() * 999),
    id: Math.max(...STABLE.horses.map(h => h.id || 0)) + 1,
    rec: { rides: 0, clear: 0, m: 0 },
  };
  STABLE.horses.push(h);
  stableSave();
  STABLE.cur = STABLE.horses.length - 1;
  Object.assign(cfg, hOnly(h));
  save();
  shaping = true;
  setTimeout(() => {
    rebuildHorse();
    shaping = false;
    resetRide();
    setMode('custom');
    buildCust();
  }, 30);
}
function stableRetire() {
  if (STABLE.horses.length < 2) return;
  STABLE.horses.splice(STABLE.cur, 1);
  STABLE.cur = Math.max(0, STABLE.cur - 1);
  const h = STABLE.horses[STABLE.cur],
    nb = h.breed !== cfg.breed;
  Object.assign(cfg, hOnly(Object.assign({}, DEF, h)));
  save();
  if (nb) {
    shaping = true;
    setTimeout(() => {
      rebuildHorse();
      shaping = false;
      buildCust();
    }, 30);
  } else {
    paintHorse(horse, cfg);
    buildCust();
  }
}
function stableRide(clear, m) {
  const r = STABLE.horses[STABLE.cur].rec || (STABLE.horses[STABLE.cur].rec = { rides: 0, clear: 0, m: 0 });
  r.rides++;
  if (clear) r.clear++;
  r.m += m;
  stableSave();
}
function stableLine() {
  const h = STABLE.horses[STABLE.cur],
    r = h.rec || { rides: 0, clear: 0, m: 0 };
  return (
    (cfg.name || 'Your horse') +
    ' · ' +
    breed().n +
    (r.rides
      ? ' — ' +
        r.rides +
        (r.rides === 1 ? ' ride' : ' rides') +
        ' · ' +
        r.clear +
        ' clear · ' +
        (r.m / 1000).toFixed(1) +
        ' km'
      : ' — fresh out of the paddock')
  );
}
function renderStable() {
  const el = $('#stable');
  if (!el) return;
  el.textContent = '';
  STABLE.horses.forEach((h, i) => {
    const b = document.createElement('button'),
      c = COATS[h.coat] || COATS.bay;
    b.className = 'chip' + (i === STABLE.cur ? ' on' : '');
    b.dataset.i = i;
    const dot = document.createElement('i');
    dot.style.background = '#' + new THREE.Color(c.body).getHexString();
    dot.style.borderColor = '#' + new THREE.Color(c.hair).getHexString();
    b.append(dot, h.name || 'Horse');
    b.title = (BREEDS[h.breed] || BREEDS.thoroughbred).n;
    el.append(b);
  });
  if (STABLE.horses.length < STABLE_MAX) {
    const b = document.createElement('button');
    b.className = 'chip add';
    b.id = 'bNewHorse';
    b.textContent = '+ New horse';
    el.append(b);
  }
  const rt = $('#bRetire');
  if (rt) {
    rt.classList.toggle('hide', STABLE.horses.length < 2);
    rt.textContent = 'Retire ' + (cfg.name || 'this horse');
    rt.dataset.armed = '';
  }
}
$('#stable').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'bNewHorse') stableNew();
  else stableSelect(+b.dataset.i);
};
$('#bRetire').onclick = e => {
  const b = e.currentTarget;
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.textContent = 'Tap again to retire ' + (cfg.name || 'this horse');
    return;
  }
  stableRetire();
  renderStable();
};
