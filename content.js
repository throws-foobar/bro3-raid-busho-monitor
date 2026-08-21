(function () {
  const TARGET_PATH = '/card/event_battle_top.php';
  const MIN_INTERVAL_SEC = 30;
  const DEFAULT_INTERVAL_SEC = 30;
  const DAMEGE_OPTIONS = [
    { value: '1', label: '攻撃' },
    { value: '2', label: '防御' },
    { value: '4', label: '速度' },
    { value: '3', label: '知力' },
  ];
  const HP_OPTIONS = [
    { value: '0', label: 'すべて' },
    { value: '1', label: '～100,000' },
    { value: '2', label: '～5,000,000' },
    { value: '3', label: '～20,000,000' },
    { value: '4', label: '20,000,001～' },
  ];
  const DEFAULT_DAMEGE = ['1', '4'];
  const DEFAULT_HP = '4';
  const DAMAGE_TYPE_COLORS = {
    '攻撃戦': '#ff5c5c',
    '防御戦': '#4da6ff',
    '速度戦': '#11c9c9',
    '知力戦': '#e0703f',
  };
  const DETAIL_PAGE_PATH = '/card/event_battle_attack.php';
  const SORT_FIELD_KILL_GAUGE = '8';
  const SORT_ORDER_DESC = '1';
  const BATTLE_TYPE_SORT_FIELD2 = {
    '攻撃戦': '9', // 攻撃力
    '防御戦': '11', // 歩兵防御
    '知力戦': '10', // 知力
    '速度戦': '15', // 移動速度
  };
  const FILTER_RARITY_SL = '70';
  const FILTER_SLOT_RELEASED = '3';
  const DEFAULT_THUMBNAIL_SIZE = '104';
  const STORAGE_KEY = 'nbwSettings';
  const BANNER_ID = 'npcbusho-watcher-banner';

  let timerId = null;
  let settings = {
    intervalSec: DEFAULT_INTERVAL_SEC,
    damege: DEFAULT_DAMEGE.slice(),
    hp: DEFAULT_HP,
    position: null,
  };

  function buildTargetUrl() {
    // location.origin がホスト(w1, w4 等)を自動判定するので、どのワールドでも動作する
    const params = new URLSearchParams();
    settings.damege.forEach((v) => params.append('filter_damege[]', v));
    params.append('filter_scope', '0');
    params.append('filter_hp', settings.hp);
    params.append('scope', '3');
    return location.origin + TARGET_PATH + '?' + params.toString();
  }

  function ensureBanner() {
    let banner = document.getElementById(BANNER_ID);
    if (banner) return banner;

    const damegeHtml = DAMEGE_OPTIONS.map(
      (opt) =>
        '<label class="nbw-check-label"><input type="checkbox" class="nbw-damege-checkbox" value="' +
        opt.value +
        '">' +
        opt.label +
        '</label>'
    ).join('');
    const hpHtml = HP_OPTIONS.map(
      (opt) =>
        '<label class="nbw-check-label"><input type="radio" name="nbw-hp" class="nbw-hp-radio" value="' +
        opt.value +
        '">' +
        opt.label +
        '</label>'
    ).join('');

    banner = document.createElement('div');
    banner.id = BANNER_ID;
    banner.innerHTML =
      '<div class="nbw-header">' +
      '<span class="nbw-title">幻影武将モニター</span>' +
      '<span class="nbw-status" id="nbw-status">--</span>' +
      '<button type="button" class="nbw-btn" id="nbw-settings-toggle" title="設定">&#9881;</button>' +
      '<button type="button" class="nbw-btn" id="nbw-refresh" title="今すぐチェック">&#8635;</button>' +
      '<button type="button" class="nbw-btn" id="nbw-minimize" title="最小化">_</button>' +
      '<button type="button" class="nbw-btn" id="nbw-close" title="閉じる">&times;</button>' +
      '</div>' +
      '<div class="nbw-settings-panel" id="nbw-settings-panel">' +
      '<div class="nbw-settings-row">' +
      '<label class="nbw-settings-label">チェック間隔</label>' +
      '<span class="nbw-interval-wrap">' +
      '<input type="number" id="nbw-interval" class="nbw-interval-input" min="' + MIN_INTERVAL_SEC + '" step="1">' +
      '<span class="nbw-interval-unit">秒</span>' +
      '</span>' +
      '</div>' +
      '<div class="nbw-settings-row">' +
      '<label class="nbw-settings-label">ダメージ判定</label>' +
      '<div class="nbw-checkbox-group" id="nbw-damege-group">' + damegeHtml + '</div>' +
      '</div>' +
      '<div class="nbw-settings-row">' +
      '<label class="nbw-settings-label">残り体力</label>' +
      '<div class="nbw-radio-group" id="nbw-hp-group">' + hpHtml + '</div>' +
      '</div>' +
      '<button type="button" class="nbw-save-btn" id="nbw-save">保存</button>' +
      '</div>' +
      '<div class="nbw-body" id="nbw-body"><div class="nbw-empty">まだチェックしていません</div></div>';

    document.documentElement.appendChild(banner);

    applyBannerPosition(banner);
    makeBannerDraggable(banner);
    populateSettingsPanel(banner);

    banner.querySelector('#nbw-settings-toggle').addEventListener('click', () => {
      populateSettingsPanel(banner);
      banner.classList.toggle('nbw-settings-open');
    });
    banner.querySelector('#nbw-save').addEventListener('click', () => saveSettings(banner));
    banner.querySelector('#nbw-refresh').addEventListener('click', () => checkNow());
    banner.querySelector('#nbw-minimize').addEventListener('click', () => {
      banner.classList.toggle('nbw-collapsed');
    });
    banner.querySelector('#nbw-close').addEventListener('click', () => {
      stop();
      banner.remove();
    });

    return banner;
  }

  function applyBannerPosition(banner) {
    const pos = settings.position;
    if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
      banner.style.left = pos.left + 'px';
      banner.style.top = pos.top + 'px';
      banner.style.right = 'auto';
    }
  }

  function savePosition(pos) {
    settings.position = pos;
    chrome.storage.local.set({ [STORAGE_KEY]: settings });
  }

  function makeBannerDraggable(banner) {
    const header = banner.querySelector('.nbw-header');
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = banner.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      banner.style.left = startLeft + 'px';
      banner.style.top = startTop + 'px';
      banner.style.right = 'auto';
      startX = e.clientX;
      startY = e.clientY;
      banner.classList.add('nbw-dragging');
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const maxLeft = Math.max(window.innerWidth - banner.offsetWidth, 0);
      const maxTop = Math.max(window.innerHeight - banner.offsetHeight, 0);
      const newLeft = Math.min(Math.max(startLeft + (e.clientX - startX), 0), maxLeft);
      const newTop = Math.min(Math.max(startTop + (e.clientY - startY), 0), maxTop);
      banner.style.left = newLeft + 'px';
      banner.style.top = newTop + 'px';
    });

    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      banner.classList.remove('nbw-dragging');
      savePosition({ left: parseInt(banner.style.left, 10), top: parseInt(banner.style.top, 10) });
    });
  }

  function populateSettingsPanel(banner) {
    banner.querySelector('#nbw-interval').value = settings.intervalSec;
    banner.querySelectorAll('.nbw-damege-checkbox').forEach((cb) => {
      cb.checked = settings.damege.includes(cb.value);
    });
    banner.querySelectorAll('.nbw-hp-radio').forEach((r) => {
      r.checked = r.value === settings.hp;
    });
  }

  function saveSettings(banner) {
    let intervalVal = parseInt(banner.querySelector('#nbw-interval').value, 10);
    if (isNaN(intervalVal) || intervalVal < MIN_INTERVAL_SEC) intervalVal = MIN_INTERVAL_SEC;

    const damegeVal = Array.from(banner.querySelectorAll('.nbw-damege-checkbox:checked')).map((cb) => cb.value);
    const hpChecked = banner.querySelector('.nbw-hp-radio:checked');
    const hpVal = hpChecked ? hpChecked.value : DEFAULT_HP;

    settings = { intervalSec: intervalVal, damege: damegeVal, hp: hpVal, position: settings.position };
    chrome.storage.local.set({ [STORAGE_KEY]: settings });
    populateSettingsPanel(banner);
    restartTimer();
    checkNow();
  }

  function extractDlPairs(dl) {
    const dts = Array.from(dl.querySelectorAll('dt'));
    const dds = Array.from(dl.querySelectorAll('dd'));
    const pairs = [];
    for (let i = 0; i < Math.min(dts.length, dds.length); i++) {
      pairs.push([dts[i].textContent.trim(), dds[i].textContent.trim()]);
    }
    return pairs;
  }

  function submitDetailNavigation(entryId, damageType) {
    const form = document.createElement('form');
    form.method = 'post';
    form.action = location.origin + DETAIL_PAGE_PATH;
    form.style.display = 'none';

    function addField(name, value) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }

    addField('entry_id', entryId);
    addField('target_card', '0');
    addField('sort_order[]', SORT_FIELD_KILL_GAUGE);
    addField('sort_order_type[]', SORT_ORDER_DESC);
    const sortField2 = BATTLE_TYPE_SORT_FIELD2[damageType];
    if (sortField2) {
      addField('sort_order[]', sortField2);
      addField('sort_order_type[]', SORT_ORDER_DESC);
    }
    addField('show_deck_card_count', DEFAULT_THUMBNAIL_SIZE);
    addField('btn_change_flg', '1');
    addField('l', '0');
    addField('p', '');
    addField('card_filter[1][]', FILTER_RARITY_SL);
    addField('card_filter[8][]', FILTER_SLOT_RELEASED);

    document.body.appendChild(form);
    form.submit();
  }

  function buildCard(npcEl) {
    const dls = Array.from(npcEl.querySelectorAll('dl'));
    let pairs = [];
    dls.forEach((dl) => {
      pairs = pairs.concat(extractDlPairs(dl));
    });

    const img = npcEl.querySelector('img');
    const detailAnchor = npcEl.querySelector('.Battle_detail a');

    const card = document.createElement('div');
    card.className = 'nbw-card';

    if (img) {
      const imgClone = document.createElement('img');
      imgClone.src = img.src;
      imgClone.className = 'nbw-thumb';
      card.appendChild(imgClone);
    }

    const info = document.createElement('div');
    info.className = 'nbw-info';
    pairs.forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'nbw-row';
      const l = document.createElement('span');
      l.className = 'nbw-label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'nbw-value';
      v.textContent = value;
      if (label === 'ダメージ判定' && DAMAGE_TYPE_COLORS[value]) {
        v.style.color = DAMAGE_TYPE_COLORS[value];
      }
      row.appendChild(l);
      row.appendChild(v);
      info.appendChild(row);
    });
    card.appendChild(info);

    if (detailAnchor) {
      const entryId = (pairs.find(([label]) => label === '戦闘No') || [])[1];
      const damageType = (pairs.find(([label]) => label === 'ダメージ判定') || [])[1];

      const link = document.createElement('a');
      link.href = 'javascript:void(0);';
      link.className = 'nbw-detail-link';
      link.textContent = '詳細を開く';
      if (entryId) {
        link.addEventListener('click', () => submitDetailNavigation(entryId, damageType));
      } else {
        const onclickAttr = detailAnchor.getAttribute('onclick');
        if (onclickAttr) link.setAttribute('onclick', onclickAttr);
      }
      card.appendChild(link);
    }

    return card;
  }

  function renderResults(npcList) {
    const banner = ensureBanner();
    const body = banner.querySelector('#nbw-body');
    body.innerHTML = '';

    if (!npcList.length) {
      const empty = document.createElement('div');
      empty.className = 'nbw-empty';
      empty.textContent = '該当する幻影武将はいません';
      body.appendChild(empty);
      return;
    }

    const countLabel = document.createElement('div');
    countLabel.className = 'nbw-count';
    countLabel.textContent = npcList.length + ' 件該当';
    body.appendChild(countLabel);

    npcList.forEach((npcEl) => body.appendChild(buildCard(npcEl)));
  }

  function setStatus(text) {
    const banner = ensureBanner();
    const status = banner.querySelector('#nbw-status');
    if (status) status.textContent = text;
  }

  async function checkNow() {
    setStatus('確認中...');
    try {
      const url = buildTargetUrl();
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const npcList = Array.from(doc.querySelectorAll('.npcBusho'));
      renderResults(npcList);
      setStatus('最終確認 ' + new Date().toLocaleTimeString('ja-JP'));
    } catch (e) {
      setStatus('取得失敗');
      console.log('[npcBusho watcher] fetch error', e);
    }
  }

  function restartTimer() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(checkNow, settings.intervalSec * 1000);
  }

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        const stored = result && result[STORAGE_KEY];
        const merged = {
          intervalSec: DEFAULT_INTERVAL_SEC,
          damege: DEFAULT_DAMEGE.slice(),
          hp: DEFAULT_HP,
          position: null,
        };
        if (stored && typeof stored === 'object') {
          if (typeof stored.intervalSec === 'number' && stored.intervalSec >= MIN_INTERVAL_SEC) {
            merged.intervalSec = stored.intervalSec;
          }
          if (Array.isArray(stored.damege)) {
            merged.damege = stored.damege.filter((v) => DAMEGE_OPTIONS.some((o) => o.value === v));
          }
          if (typeof stored.hp === 'string' && HP_OPTIONS.some((o) => o.value === stored.hp)) {
            merged.hp = stored.hp;
          }
          if (
            stored.position &&
            typeof stored.position.left === 'number' &&
            typeof stored.position.top === 'number'
          ) {
            merged.position = { left: stored.position.left, top: stored.position.top };
          }
        }
        resolve(merged);
      });
    });
  }

  async function start() {
    settings = await loadSettings();
    ensureBanner();
    checkNow();
    restartTimer();
  }

  function stop() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  start();
})();
