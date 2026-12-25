// 2000x921 のバトルアリーナ画面を基準にした固定レイアウト
const BASE_W = 2000;
const BASE_H = 921;
const ICON_RECTS = [
  [1304, 265, 76, 76],
  [1383, 265, 76, 76],
  [1460, 265, 80, 78],
  [1543, 266, 74, 76],
  [1618, 266, 80, 78],
];
const PARTY_Y = [0, 190, 375];

const DIM = 256;
const THRESHOLD = 0.85;

const raw = atob(TEMPLATES.data);
const bytes = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
const tpl = new Float32Array(bytes.length);
for (let i = 0; i < bytes.length; i++) tpl[i] = (bytes[i] - 128) / 127;
const N = TEMPLATES.uids.length;
const cidNames = {};
for (let i = 0; i < N; i++) {
  const cid = String(Math.floor(Number(TEMPLATES.uids[i]) / 100) * 100 + 1);
  cidNames[cid] = TEMPLATES.names[i];
}

const PALETTE = [
  ["#2563eb", "#1e3a8a"],
  ["#7c3aed", "#4c1d95"],
  ["#059669", "#064e3b"],
  ["#db2777", "#831843"],
  ["#d97706", "#78350f"],
  ["#0891b2", "#164e63"],
];

let img = null;

function feat(x, y, w, h) {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const cx = c.getContext("2d");
  cx.drawImage(img, x, y, w, h, 0, 0, 16, 16);
  const d = cx.getImageData(0, 0, 16, 16).data;
  const f = new Float32Array(DIM);
  let mean = 0;
  for (let i = 0; i < DIM; i++) {
    const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    f[i] = v;
    mean += v;
  }
  mean /= DIM;
  let norm = 0;
  for (let i = 0; i < DIM; i++) {
    f[i] -= mean;
    norm += f[i] * f[i];
  }
  norm = Math.sqrt(norm) + 1e-6;
  for (let i = 0; i < DIM; i++) f[i] /= norm;
  return f;
}

function match(f) {
  let best = -1;
  let bi = -1;
  for (let t = 0; t < N; t++) {
    let s = 0;
    const off = t * DIM;
    for (let i = 0; i < DIM; i++) s += tpl[off + i] * f[i];
    if (s > best) {
      best = s;
      bi = t;
    }
  }
  return [best, bi];
}

function detectIcon(x, y, w, h) {
  let best = [-1, -1];
  for (const dx of [-4, 0, 4]) {
    for (const dy of [-4, 0, 4]) {
      for (const sx of [0.55, 0.6, 0.65]) {
        const rx = x + w * 0.11 + dx;
        const ry = y + h * 0.19 + dy;
        const rw = w * sx;
        const rh = h * (sx - 0.1);
        const f = feat(rx, ry, rw, rh);
        const [s, i] = match(f);
        if (s > best[0]) best = [s, i];
      }
    }
  }
  return best;
}

function fallbackSvg(name, uid) {
  const idx = Number(String(uid).slice(-3)) % PALETTE.length;
  const [c1, c2] = PALETTE[Number.isNaN(idx) ? 0 : idx];
  const label = name.slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
    </linearGradient></defs>
    <rect width="96" height="96" fill="url(#g)"/>
    <text x="48" y="58" text-anchor="middle" fill="#fff" font-size="24" font-weight="700" font-family="sans-serif">${label}</text>
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function createIconEl(unit, showStar) {
  const wrap = document.createElement("div");
  wrap.className = "unit-icon-wrap";
  const image = document.createElement("img");
  image.src = `https://redive.estertion.win/icon/unit/${unit.uid}.webp`;
  image.alt = unit.name;
  image.loading = "lazy";
  image.onerror = () => {
    image.onerror = null;
    image.src = fallbackSvg(unit.name, unit.uid);
  };
  wrap.appendChild(image);
  if (showStar && unit.star === 6) {
    const star = document.createElement("span");
    star.className = "star-badge";
    star.textContent = "★6";
    wrap.appendChild(star);
  }
  return wrap;
}

function detectPcIcon(row, column) {
  // 16:9 のゲーム領域を下端に合わせ、タイトルバーを除く。座標は幅1257px基準。
  const scale = img.width / 1257;
  const top = img.height - img.width * 9 / 16;
  const x = 873 + column * 63;
  const y = 213 + row * 151;
  let best = [-1, -1];
  for (const dx of [4, 5, 6, 7]) {
    for (const dy of [11.5, 12, 12.5]) {
      for (const w of [39, 40]) {
        const result = match(feat((x + dx) * scale, top + (y + dy) * scale, w * scale, (w - 6) * scale));
        if (result[0] > best[0]) best = result;
      }
    }
  }
  return best;
}

function run() {
  const ratio = img.width / img.height;
  const isPc = ratio >= 1.55 && ratio <= 1.78;
  const sx = img.width / BASE_W;
  const sy = img.height / BASE_H;
  const parties = [];
  for (let p = 0; p < 3; p++) {
    const defense = [];
    for (let j = 0; j < 5; j++) {
      const [bx, by, bw, bh] = ICON_RECTS[j];
      const [score, idx] = isPc
        ? detectPcIcon(p, j)
        : detectIcon(bx * sx, (by + PARTY_Y[p]) * sy, bw * sx, bh * sy);
      defense.push({
        name: idx >= 0 ? TEMPLATES.names[idx] : "?",
        uid: idx >= 0 ? TEMPLATES.uids[idx] : "",
        score,
      });
    }
    parties.push({ label: `${p + 1}人目`, defense, results: null, loaded: false, open: false });
  }
  renderParties(parties);
}

function renderResultsContent(party) {
  const frag = document.createDocumentFragment();
  const header = document.createElement("div");
  header.className = "results-header";
  const title = document.createElement("span");
  title.className = "results-title";
  title.textContent = `攻撃編成（${party.label}）`;
  const count = document.createElement("span");
  count.className = "results-count";
  count.textContent = `${party.results.length}件`;
  header.appendChild(title);
  header.appendChild(count);
  frag.appendChild(header);

  if (party.results.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const t = document.createElement("div");
    t.className = "empty-title";
    t.textContent = "該当する攻撃編成が見つかりませんでした";
    const d = document.createElement("div");
    d.className = "empty-desc";
    d.textContent = "登録データがないか、誤判定のキャラが含まれている可能性があります";
    empty.appendChild(t);
    empty.appendChild(d);
    frag.appendChild(empty);
    return frag;
  }

  const list = document.createElement("div");
  list.className = "results-list";
  for (const r of party.results) {
    const item = document.createElement("div");
    item.className = "atk-card";
    const row = document.createElement("div");
    row.className = "unit-row";
    for (const c of r.atk) {
      const cell = document.createElement("div");
      cell.className = "unit";
      const uid = String(Math.floor(c.id / 100) * 100 + (c.star === 6 ? 61 : 31));
      cell.appendChild(createIconEl({ name: cidNames[c.id] ?? String(c.id), uid, star: c.star }, true));
      const nm = document.createElement("div");
      nm.className = "unit-name";
      nm.textContent = cidNames[c.id] ?? String(c.id);
      cell.appendChild(nm);
      row.appendChild(cell);
    }
    item.appendChild(row);
    const meta = document.createElement("div");
    meta.className = "atk-meta";
    const votes = document.createElement("div");
    votes.className = "votes";
    const up = document.createElement("span");
    up.className = "vote-pill up";
    up.textContent = `👍 ${r.up}`;
    const down = document.createElement("span");
    down.className = "vote-pill down";
    down.textContent = `👎 ${r.down}`;
    votes.appendChild(up);
    votes.appendChild(down);
    const date = document.createElement("span");
    date.className = "updated-date";
    date.textContent = `更新 ${String(r.updated).slice(0, 10)}`;
    meta.appendChild(votes);
    meta.appendChild(date);
    const pipBtn = document.createElement("button");
    pipBtn.type = "button";
    pipBtn.className = "pip-btn";
    pipBtn.textContent = "PiP";
    pipBtn.addEventListener("click", () => startPip(r.atk));
    meta.appendChild(pipBtn);
    item.appendChild(meta);
    list.appendChild(item);
  }
  frag.appendChild(list);
  return frag;
}

async function searchParty(party, drawer, setButtonView) {
  if (party.loading) return;
  if (party.open) {
    party.open = false;
    drawer.classList.remove("open");
    setButtonView();
    return;
  }
  if (party.loaded) {
    party.open = true;
    drawer.classList.add("open");
    setButtonView();
    return;
  }
  party.loading = true;
  setButtonView();
  const def = party.defense
    .map((u) => Math.floor(Number(u.uid) / 100) * 100 + 1)
    .join(",");
  try {
    const res = await fetch(`/api/search?def=${def}`);
    const data = await res.json();
    party.results = data.code === 0 ? (data.data?.result ?? []) : [];
    party.error = data.code !== 0 ? `検索エラー: ${data.code} ${data.message ?? ""}` : null;
  } catch (e) {
    party.results = [];
    party.error = `検索エラー: ${e}`;
  }
  party.loading = false;
  party.loaded = true;
  party.open = true;
  drawer.textContent = "";
  if (party.error) {
    const err = document.createElement("div");
    err.className = "empty-state";
    err.textContent = party.error;
    drawer.appendChild(err);
  } else {
    drawer.appendChild(renderResultsContent(party));
  }
  drawer.classList.add("open");
  setButtonView();
}

let pipVideo = null;
let pipRaf = 0;

async function startPip(atk) {
  const W = 5 * 104 + 16;
  const H = 156;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const cx = canvas.getContext("2d");
  const images = await Promise.all(
    atk.map(
      (c) =>
        new Promise((resolve) => {
          const im = new Image();
          im.crossOrigin = "anonymous";
          const uid = Math.floor(c.id / 100) * 100 + (c.star === 6 ? 61 : 31);
          im.onload = () => resolve(im);
          im.onerror = () => resolve(null);
          im.src = `https://redive.estertion.win/icon/unit/${uid}.webp`;
        }),
    ),
  );
  const draw = () => {
    cx.fillStyle = "#151b28";
    cx.fillRect(0, 0, W, H);
    cx.textAlign = "center";
    cx.font = "12px sans-serif";
    for (let i = 0; i < atk.length; i++) {
      const x = 8 + i * 104;
      const im = images[i];
      if (im) cx.drawImage(im, x, 8, 96, 96);
      cx.fillStyle = "#f1f5f9";
      cx.fillText(cidNames[atk[i].id] ?? String(atk[i].id), x + 48, 126);
    }
    pipRaf = requestAnimationFrame(draw);
  };
  draw();
  if (!pipVideo) {
    pipVideo = document.createElement("video");
    pipVideo.muted = true;
    pipVideo.style.position = "fixed";
    pipVideo.style.width = "1px";
    pipVideo.style.height = "1px";
    pipVideo.style.opacity = "0";
    pipVideo.style.pointerEvents = "none";
    document.body.appendChild(pipVideo);
  }
  pipVideo.srcObject = canvas.captureStream();
  try {
    await pipVideo.play();
    if (pipVideo.webkitSetPresentationMode) {
      pipVideo.webkitSetPresentationMode("picture-in-picture");
    } else if (pipVideo.requestPictureInPicture) {
      await pipVideo.requestPictureInPicture();
    }
  } catch {
    cancelAnimationFrame(pipRaf);
  }
}

function renderParties(parties) {
  const root = document.getElementById("party-list");
  root.textContent = "";
  for (const party of parties) {
    const lowCount = party.defense.filter((u) => u.score < THRESHOLD).length;
    const card = document.createElement("section");
    card.className = "party-card" + (lowCount > 0 ? " has-warning" : "");
    const body = document.createElement("div");
    body.className = "party-body";

    const head = document.createElement("div");
    head.className = "party-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "party-title";
    const num = document.createElement("span");
    num.className = "party-num";
    num.textContent = party.label;
    const role = document.createElement("span");
    role.className = "party-role";
    role.textContent = "防衛編成";
    titleWrap.appendChild(num);
    titleWrap.appendChild(role);
    const pill = document.createElement("span");
    pill.className = "status-pill " + (lowCount > 0 ? "bad" : "good");
    pill.textContent = lowCount > 0 ? `要確認 ${lowCount}体` : "全員 高精度";
    head.appendChild(titleWrap);
    head.appendChild(pill);
    body.appendChild(head);

    const row = document.createElement("div");
    row.className = "unit-row";
    for (const u of party.defense) {
      const isHigh = u.score >= THRESHOLD;
      const cell = document.createElement("div");
      cell.className = "unit " + (isHigh ? "high" : "low");
      cell.appendChild(createIconEl(u, false));
      const score = document.createElement("div");
      score.className = "score-tag";
      score.textContent = (isHigh ? "" : "!") + u.score.toFixed(2);
      cell.appendChild(score);
      const name = document.createElement("div");
      name.className = "unit-name";
      name.textContent = u.name;
      cell.appendChild(name);
      row.appendChild(cell);
    }
    body.appendChild(row);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-btn";
    const drawer = document.createElement("div");
    drawer.className = "results-drawer";

    const setButtonView = () => {
      if (party.loading) {
        btn.classList.remove("is-open");
        btn.disabled = true;
        btn.textContent = "検索中...";
        return;
      }
      btn.disabled = false;
      if (party.open) {
        btn.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        btn.textContent = `検索結果を閉じる（${party.results.length}件）`;
      } else {
        btn.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        btn.textContent = party.loaded
          ? `検索結果を表示（${party.results.length}件）`
          : "この編成で検索";
      }
    };
    btn.addEventListener("click", () => searchParty(party, drawer, setButtonView));
    setButtonView();

    body.appendChild(btn);
    card.appendChild(body);
    card.appendChild(drawer);
    root.appendChild(card);
  }
}

const fileInput = document.getElementById("file-input");
const emptyDrop = document.getElementById("empty-drop");
emptyDrop.addEventListener("click", () => fileInput.click());
const pickBtn = document.getElementById("pick-btn");
const fileNameEl = document.getElementById("file-name");
const thumbBox = document.getElementById("thumb-box");
const previewFrame = document.getElementById("preview-frame");
const previewToggle = document.getElementById("preview-toggle");
const previewToggleText = document.getElementById("preview-toggle-text");
const previewBody = document.getElementById("preview-body");

pickBtn.addEventListener("click", () => fileInput.click());
previewToggle.addEventListener("click", () => {
  const isOpen = previewBody.classList.toggle("open");
  previewToggle.setAttribute("aria-expanded", String(isOpen));
  previewToggleText.textContent = isOpen ? "隠す" : "確認";
});

function loadImage(file, name = file.name) {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => {
    if (img) URL.revokeObjectURL(img.src);
    img = im;
    emptyDrop.style.display = "none";
    fileNameEl.textContent = `${name}（判定済み）`;
    thumbBox.textContent = "";
    const th = document.createElement("img");
    th.src = url;
    th.alt = "選択したスクリーンショット";
    thumbBox.appendChild(th);
    previewFrame.textContent = "";
    const pv = document.createElement("img");
    pv.src = url;
    pv.alt = "選択したスクリーンショット";
    previewFrame.appendChild(pv);
    run();
  };
  im.onerror = () => {
    URL.revokeObjectURL(url);
    alert("画像を読み込めませんでした。");
  };
  im.src = url;
}

document.addEventListener("paste", (e) => {
  const file = Array.from(e.clipboardData?.files ?? []).find(f => f.type.startsWith("image/"));
  if (!file) return;
  e.preventDefault();
  loadImage(file, "クリップボード");
});

const pasteBtn = document.getElementById("paste-btn");
if (!navigator.clipboard?.read) pasteBtn.remove();
pasteBtn.addEventListener("click", async () => {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find(t => t.startsWith("image/"));
      if (type) {
        loadImage(await item.getType(type), "クリップボード");
        return;
      }
    }
    alert("クリップボードに画像がありません。");
  } catch {
    alert("クリップボードを読み込めませんでした。貼り付けを許可するか、画像選択をお試しください。");
  }
});

fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) loadImage(file);
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file) loadImage(file);
});
