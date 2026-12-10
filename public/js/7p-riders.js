// Ridgeline Cross-Country — who's riding: a shared device keeps several riders (see RIDERS in 1-core), each with their
// own horses, name, best times, medals and leaderboard place. Switching rider reloads the game as that rider.
const RIDER_MAX = 8,
  RIDER_HUES = ['#2f6b45', '#d7263d', '#2b6cb0', '#b7791f', '#6b46c1', '#0f766e', '#c05621', '#475569'];
const riderHue = r => RIDER_HUES[RIDERS.list.indexOf(r) % RIDER_HUES.length];
const riderLabel = r => r.name || 'Rider ' + (RIDERS.list.indexOf(r) + 1);
const riderKey = (r, k) => (r.k ? 'xc-r' + r.k + '.' + k : k);
function riderHorses(r) {
  try {
    const s = JSON.parse(localStorage.getItem(riderKey(r, 'xc-stable')));
    return (s && Array.isArray(s.horses) && s.horses.length) || 1;
  } catch (e) {
    return 1;
  }
}
function avatar(r) {
  return '<i class="rav" style="background:' + riderHue(r) + '">' + escH(riderLabel(r)[0].toUpperCase()) + '</i>';
}
function escH(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
function riderBadge() {
  const av = $('#ridAv');
  av.className = 'rav';
  av.style.background = riderHue(RIDER);
  av.textContent = riderLabel(RIDER)[0].toUpperCase();
  $('#ridName').textContent = riderLabel(RIDER);
}
let riderDel = null;
function renderRiders() {
  const box = $('#riderList');
  box.innerHTML = RIDERS.list
    .map((r, i) => {
      const n = riderHorses(r),
        sub = n + (n > 1 ? ' horses' : ' horse');
      if (r === RIDER)
        return (
          '<div class="rrow on">' +
          avatar(r) +
          '<div class="rtx"><input id="riderMe" maxlength="20" autocomplete="off" aria-label="Your rider name" placeholder="Your name" value="' +
          escH(r.name) +
          '"><small>Riding now · ' +
          sub +
          '</small></div></div>'
        );
      return (
        '<div class="rrow" data-i="' +
        i +
        '" role="button" tabindex="0">' +
        avatar(r) +
        '<div class="rtx"><b>' +
        escH(riderLabel(r)) +
        '</b><small>' +
        sub +
        '</small></div><button class="chip rdel' +
        (riderDel === r ? ' sure' : '') +
        '" data-del="' +
        i +
        '">' +
        (riderDel === r ? 'Remove for good?' : 'Remove') +
        '</button></div>'
      );
    })
    .join('');
  show('#addRiderRow', RIDERS.list.length < RIDER_MAX);
  $('#riderMe').oninput = e => {
    cfg.rider = e.target.value.trim().slice(0, 20);
    save();
    $('#rider').value = cfg.rider;
  };
}
function riderSwitch(r) {
  save();
  RIDERS.cur = r.k;
  ridersSave();
  try {
    sessionStorage.setItem('xc-picked', '1');
  } catch (e) {}
  location.reload();
}
// removing a rider clears everything kept for them on this device (their posted times stay on the leaderboard)
function riderRemove(r) {
  const gone = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (r.k ? k.startsWith('xc-r' + r.k + '.') : RIDER_KEYS.test(k)) gone.push(k);
    }
    gone.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  RIDERS.list.splice(RIDERS.list.indexOf(r), 1);
  ridersSave();
  riderBadge();
}
$('#riderList').addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (d) {
    const r = RIDERS.list[+d.dataset.del];
    if (riderDel === r) {
      riderDel = null;
      riderRemove(r);
      $('#riderMsg').textContent = riderLabel(r) + ' was removed from this device.';
    } else riderDel = r;
    return renderRiders();
  }
  const row = e.target.closest('.rrow[data-i]');
  if (row) riderSwitch(RIDERS.list[+row.dataset.i]);
});
$('#riderList').addEventListener('keydown', e => {
  const row = e.target.closest('.rrow[data-i]');
  if (row && (e.key === 'Enter' || e.key === ' ')) riderSwitch(RIDERS.list[+row.dataset.i]);
});
function riderAdd() {
  const n = $('#newRider').value.trim().slice(0, 20);
  if (!n) {
    $('#riderMsg').textContent = "Type the new rider's name first.";
    return $('#newRider').focus();
  }
  if (RIDERS.list.length >= RIDER_MAX) return;
  const k = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
  const r = { k, name: n };
  RIDERS.list.push(r);
  riderSwitch(r);
}
$('#bAddRider').onclick = riderAdd;
$('#newRider').addEventListener('keydown', e => {
  if (e.key === 'Enter') riderAdd();
});
// the leaderboard's name box is the same name
$('#rider').addEventListener('input', () => {
  riderBadge();
});
new MutationObserver(() => {
  if (!$('#pop-rider').classList.contains('hide')) {
    riderDel = null;
    renderRiders();
  }
}).observe($('#pop-rider'), { attributes: true, attributeFilter: ['class'] });
riderBadge();
// on a device more than one rider uses, ask who's riding when the game opens (once a visit)
(() => {
  let picked = null;
  try {
    picked = sessionStorage.getItem('xc-picked');
    sessionStorage.setItem('xc-picked', '1');
  } catch (e) {}
  if (RIDERS.list.length > 1 && !picked) setTimeout(() => mode === 'menu' && !menuOpen && menuPop('rider'), 600);
})();
