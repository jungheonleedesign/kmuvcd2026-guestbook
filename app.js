/* 방명록 — app.js (2026-12-07, 위빙의 두 특성으로 다시 짬)
   - 글이 메인(Monoplex KR), 실이 서브(Geodeup2). 실 = 영수증 웹(typing)의 위빙 후가공 그대로:
     글자마다 Geodeup2 + 반전본을 축에 맞대고, 겹침은 글마다 0~15% + 글자를 따라 ±8% 물결, 맞대는 방향은 글자마다 18% 확률로 바뀜.
     시드 = 쓰기 시작한 시각(rec.s, 없으면 남긴 시각). 쓰는 단 옆 실과 판의 실이 같은 모양이에요. Geodeup2에 없는 글자(영문·기호)는 실에서 빠짐.
   - 쓰는 단 옆: 글을 치는 동안 그 글의 실이 위→아래로 같이 쳐짐(영수증 웹 화면처럼 선 글자 + 좌우 반전본). 짜인 만큼 아래 날실(5번 실)을 덮어요.
   - GRID = 조직도(교차): 세로 날실 = 시간(한 가닥 = 5분, 한 시간 넘게 빈 시간은 한 시간으로 줄임), 가로 씨실 = 후기 하나(최근이 맨 위).
     후기 줄은 남긴 시각의 날실에서 시작해 오른쪽으로 글자 수만큼. 칸마다 평직(한 칸 건너 하나): 씨실이 위 = 그 글자의 Geodeup 실(미색 바탕),
     날실이 위 = 비워 두어 날실이 지나감. 가리키거나 누르면 미색 띠 위에 그 줄의 글 전체(Monoplex). 확대·축소 없음, 휠·끌기 = 옆으로(판이 그 때의 줄을 따라 위아래로).
   - ROW = 북의 왕복: 후기 하나 = 북이 한 번 지나간 줄(닉네임 · 글 · 시각 + 그 아래 그 글의 실). 줄마다 방향이 바뀌고(→, ←),
     양 끝 식서 날실에서 실이 꺾여 다음 줄로 이어져요. 최근 줄이 맨 위, 아래로 내리면 옛 글. 기본 화면 = ROW.
   - 쓰는 단: 닉네임(비우면 익명) → 글 → [ 완료 ](= Enter). [ 처음으로 ]는 치던 글을 비우고 표지로.
   - 색(2026-12-13): 바탕 연청록 하나로 고정. 실 색은 글마다 하나(theme.js THREADS, 쓰기 시작할 때 정해져 기록에 c로 남음).
   - 표지: 처음 켤 때·처음으로 때 화면 전체를 덮음. 아무 키·클릭이면 풀리며 쓰는 화면으로.
   - 남긴 글은 전부 기록(localStorage, 상한 없음). 쓰는 중 30초·완료 뒤 10초 입력이 없으면 처음으로. */
"use strict";

const CFG = { storeKey: "guestbook-entries", nameMax: 20, bodyMax: 100,
  idleSec: 30,       // 쓰는 중 입력이 없으면 처음으로
  doneSec: 10,       // 완료한 뒤 입력이 없으면 처음으로
  unitMin: 5,        // 날실 한 가닥 = 5분
  gapCapMin: 60 };   // 한 시간 넘게 아무도 안 쓴 시간(밤 등)은 한 시간으로 줄여요
const ALLOWED = /[가-힣ㄱ-ㅎㅏ-ㅣᄀ-ᇿ\x20-\x7E]/;

const $ = (id) => document.getElementById(id);
const taxis = $("taxis"), field = $("field"), gridLayer = $("gridLayer"), plane = $("plane"), warpsEl = $("warps"), gridRows = $("gridRows");
const rowLayer = $("rowLayer"), rowPlane = $("rowPlane"), rowShift = $("rowShift"), selv = $("selv");
const strandIn = $("strandIn"), measureEl = $("measure");
const barX = $("barX"), barY = $("barY"), shuttle = $("shuttle"), loom = $("loom");
const F = {
  name: { input: $("nameIn"), text: $("nameText"), line: $("nameLine"), max: CFG.nameMax },
  body: { input: $("bodyIn"), text: $("bodyText"), line: $("bodyLine"), max: CFG.bodyMax },
};

let BH, FS, WF, MG, FW, FH, LW, SC, FT, T, CW, CH, GF, WT, RF, RX, LH, TOP, WW, AW, GAP;
let view = "row", cur = "name", done = false;
let busy = false, moving = false;
let entries = [], cols = [];
let pan = { x: 0, y: 0 }, zoom = 1, rscroll = 0;

const len = (s) => [...s].length;
const pad2 = (n) => String(n).padStart(2, "0");
const stamp = (at) => { const d = new Date(at); return `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ---------- 크기: 화면에 맞춰 ---------- */
function layout() {
  const vw = innerWidth, vh = innerHeight;
  FS = Math.max(12, Math.round(vh * 0.013));
  WF = Math.round(FS * 1.6);
  MG = Math.round(FS * 1.8);
  LW = Math.round(vw * 0.3);
  FT = Math.max(14, Math.round(vh * 0.026));       // 쓰는 단 옆 실 글자(1080px에서 28px → 한 화면 약 37자, 넘치면 위로 감김)
  SC = 2 * FT + MG;
  FW = vw - LW - MG * 2 - SC;
  FH = vh;
  T = Math.max(6, Math.round(FS * 0.7));
  CW = Math.round(FS * 1.056) + 1;                   // 조직도 칸 = 한글 한 자 폭
  GF = CW;                                           // 조직도 실 글자: 한글 한 자 = 한 칸(Geodeup 한글은 정확히 1em) → 실이 빈틈 없이 붙어요
  CH = Math.round(CW * 2.1);                         // 칸 높이 = 실 한 가닥(글자 + 반전본)이 들어가는 높이
  WT = Math.max(2, Math.round(CW * 0.16));           // 시간 날실 굵기: 가는 선으로(글이 읽히게)
  RF = Math.max(8, Math.round(FS * 0.75));           // ROW 실 글자: 글보다 작게
  RX = Math.round(FS * 2.6);                         // ROW 식서에서 꺾이는 너비
  LH = Math.round(FS * 1.45);
  TOP = Math.round(MG * 2.6);
  BH = Math.round(MG + FS * 2.2 + 5 + FS * 0.9);    // 판 아래 띠 높이: 날짜·시각 줄 + 스크롤 막대
  WW = Math.round(FS * 1.056 * 7);
  AW = Math.round(FS * 0.528 * 12.5);
  GAP = Math.round(FS * 1.2);
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries({ top: TOP, bh: BH, fs: FS, wf: WF, m: MG, fw: FW, lw: LW, sc: SC, ft: FT, t: T, cw: CW, ch: CH, gf: GF, wt: WT, rf: RF, lh: LH, ww: WW, aw: AW }))
    r.setProperty("--" + k, v + "px");
}

/* ---------- 실: 영수증 웹(typing/print.js) 위빙 후가공과 같은 값 ---------- */
const WEAVE = { topChance: 0.5, overlapBasePct: 0, overlapRandomPct: 15,
  vary: { overlapSwingPct: 8, smooth: 0.7, maxOverlapPct: 35, sideSwitchChance: 0.18 } };
const THREAD_CHARS = /[가-힣ㄱ-ㅎㅏ-ㅣ0-9 ,.]/;
const ASC = 0.4;                                  // Geodeup2 윗선 = 기준선 위 0.4em
function seededRandom(seed) {                     // print.js와 같은 mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function varyLine(count, weave, rnd) {            // print.js varyLine과 같은 계산(앞 글자의 값은 글이 길어져도 그대로)
  const v = WEAVE.vary, out = [];
  let wave = 0, side = weave.side;
  const keep = Math.sqrt(1 - v.smooth * v.smooth);
  for (let i = 0; i < count; i++) {
    wave = v.smooth * wave + keep * (rnd() * 2 - 1);
    const pct = weave.overlap * 100 + wave * v.overlapSwingPct;
    if (i > 0 && rnd() < v.sideSwitchChance) side = side === "top" ? "bottom" : "top";
    out.push({ overlap: Math.min(Math.max(pct, 0), v.maxOverlapPct) / 100, side });
  }
  return out;
}
// 글자 자리마다 겹침·방향(글자 자리 = 글의 몇 번째 글자)
function looksFor(seed) {
  const rnd = seededRandom((seed % 4294967296) ^ 0x9e3779b9);
  const weave = { overlap: (WEAVE.overlapBasePct + rnd() * WEAVE.overlapRandomPct) / 100, side: rnd() < WEAVE.topChance ? "top" : "bottom" };
  return varyLine(CFG.bodyMax, weave, rnd);
}
const looks = [];
// 글의 실 색: 기록에 c가 있으면 그 색, 없으면(색을 정하기 전의 예전 글) 시드로 정해 늘 같은 색
// 12-13 첫 판에 남은 옛 색 값은 새 색으로 바꿔 읽음(작가 2026-12-13 "0e6c7b, 4369b2, 263a80 이렇게 실색을 정하자")
const OLDC = { "#096c7b": "#0e6c7b", "#4269b2": "#4369b2" };
// 정한 세 색이 아닌 c(12-08 방문객이 슬라이더로 고르던 판에 남은 연한 색 등)는 무시하고 시드로 정함
// (작가 2026-12-13 "이 후기만 색이 너무 연해" — 12.08 22:56 글)
const cOk = (c) => { c = c && (OLDC[c.toLowerCase()] || c.toLowerCase()); return THREADS.includes(c) ? c : null; };
const colorOf = (i) => cOk(entries[i].c) || THREADS[Math.floor(seededRandom(((entries[i].s || entries[i].at) % 4294967296) ^ 0x51ed27)() * THREADS.length)];
// 새 글의 색: 바로 앞 글과 다른 색 중 하나
function pickColor() {
  const last = entries.length ? colorOf(entries.length - 1) : null, pool = THREADS.filter((c) => c !== last);
  return pool[Math.floor(Math.random() * pool.length)];
}
const looksOf = (i) => looks[i] || (looks[i] = looksFor(entries[i].s || entries[i].at));
const isThread = (ch) => ch !== " " && THREAD_CHARS.test(ch);
// 가로 실(영수증 방향): 글자의 기준선 y. 반전본은 축(axis)을 기준으로 위아래 뒤집어요
function hBase(lk, f, axis) {
  const o = lk.overlap * f;
  return (lk.side === "bottom" ? axis - f + o / 2 : axis - o / 2) + ASC * f;
}
const adv = (() => {                             // Geodeup2 글자 폭
  const c = document.createElement("canvas").getContext("2d"), m = new Map();
  return (ch, f) => { const k = ch + f; if (!m.has(k)) { c.font = `${f}px "Geodeup2"`; m.set(k, c.measureText(ch).width); } return m.get(k); };
})();
const wM = (ch) => (/[ᄀ-ᇿㄱ-ㆎ가-힣]/.test(ch) ? 1.056 : 0.528) * FS;   // Monoplex 글자 폭(한글 = 영문 2자)
const DPR = () => Math.max(1, Math.round(devicePixelRatio || 1));

/* ---------- 쓰는 단 옆 실: 치는 대로 위→아래 ---------- */
let draftSeed = 0, draftLooks = null, draftColor = null, strandChars = [];
function strandCell(ch, lk) {
  if (!isThread(ch)) return document.createElement("i");          // 실에 없는 글자 = 빈 칸(날실만 덮음)
  const k = DPR(), f = FT * k, cv = document.createElement("canvas");
  cv.width = 2 * f; cv.height = f;
  const c = cv.getContext("2d");
  c.font = `${f}px "Geodeup2"`; c.fillStyle = "#000"; c.textBaseline = "alphabetic";
  const right = lk.side === "bottom", o = lk.overlap;               // 영수증 웹 화면의 세로 띠와 같은 맞대기
  const la = (right ? o / 2 : 1 - o / 2) * f, lb = (right ? 1 - o / 2 : o / 2) * f, y = ASC * f;
  c.fillText(ch, la, y);
  c.save(); c.translate(lb + f, 0); c.scale(-1, 1); c.fillText(ch, 0, y); c.restore();
  const g = document.createElement("i"); g.className = "sg"; g.style.setProperty("--g", `url(${cv.toDataURL()})`);
  return g;
}
function updateStrand(animate) {
  const v = F.body.input.value.replace(/^\s+/, "");
  // 한 사람의 실 색은 하나(작가 2026-12-13 "한명이 입력한 방명록은 색이 똑같아야해"): 글을 다 지웠다 다시 쳐도 색은 그대로.
  // 색은 완료·처음으로(clearFields) 때만 비워져 다음 사람에게 새로 정해져요
  if (!v) { draftSeed = 0; draftLooks = null; }
  else if (!draftSeed) { draftSeed = Date.now(); draftLooks = looksFor(draftSeed); if (!draftColor) { draftColor = pickColor(); strandIn.style.setProperty("--tc", draftColor); markTone(); } }
  const chars = [...v];
  let same = 0;
  while (same < chars.length && same < strandChars.length && chars[same] === strandChars[same]) same++;
  while (strandIn.children.length > same) strandIn.lastChild.remove();
  for (let j = same; j < chars.length; j++) {
    const cell = strandCell(chars[j], draftLooks[j]);
    strandIn.append(cell);
    if (animate && j === chars.length - 1) gsap.fromTo(cell, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.16, ease: "steps(3)" });
  }
  strandChars = chars;
  const avail = FH - MG * 2, h = chars.length * FT;                 // 넘치면 위로 감겨요(마지막 글자는 늘 화면 안)
  strandIn.style.transform = h > avail ? `translateY(${avail - h}px)` : "";
}

/* ---------- 실 색 고르기(작가 2026-12-14 "실 색을 선택할 수 있게 해보자. 전환했을때 이미 친 글자가 있다면 색 전환 트랜지션도") ----------
   [ 진청록 ] [ 파랑 ] [ 남색 ] 중 하나를 누르면 그 사람의 실 색. 이미 쳐진 옆 실이 있으면 아래 글자부터 위로 한 자씩 끊어 새 색으로 바뀜
   (색 전환·보기 전환과 같은 '아래에서 위로, 끊기며' 문법). 전환 중에 친 글자는 바로 새 색 */
let toneTl = null;
function markTone() { for (const b of document.querySelectorAll("#tones button")) b.classList.toggle("on", b.dataset.tone === draftColor); }
function setTone(c) {
  if (!THREADS.includes(c) || c === draftColor) return;
  const prev = draftColor || getComputedStyle(strandIn).getPropertyValue("--tc").trim();
  draftColor = c; markTone();
  if (toneTl) { toneTl.kill(); toneTl = null; }
  const cells = [...strandIn.children].filter((g) => g.classList.contains("sg"));
  for (const g of cells) if (!g.style.getPropertyValue("--tc")) g.style.setProperty("--tc", prev);   // 아직 옛 색인 글자는 옛 색으로 붙잡아 둠
  strandIn.style.setProperty("--tc", c);
  if (!cells.length) return;
  const gap = Math.min(0.05, 0.9 / cells.length);                   // 한 자 0.05초, 글이 길면 다 해서 0.9초 안에
  toneTl = gsap.timeline({ onComplete: () => { toneTl = null; } });
  cells.reverse().forEach((g, k) => toneTl.call(() => g.style.removeProperty("--tc"), null, k * gap));
}

// 색 견본: 그 색 직사각형 + 색 이름을 Geodeup 실로(판의 가로 실과 같은 후가공), 견본 폭만큼 되풀이해 가운데
function buildSwatches() {
  const h = Math.round(FS * 1.5), w = Math.round(FS * 3.6), f = Math.max(5, Math.round(h * 0.34)), axis = h / 2, lk = looksFor(1);
  for (const b of document.querySelectorAll("#tones .sw")) {
    const name = THREAD_NAMES[b.dataset.tone] || "실", cs = [];
    let tw = 0;
    for (let n = 0; ; n++) {
      const ch = name[n % name.length], a = adv(ch, f);
      if (tw + a > w - f * 0.6) break;
      cs.push([ch, a]); tw += a;
    }
    let g = "", x = (w - tw) / 2;
    cs.forEach(([ch, a], j) => { g += glyphPair(ch, x, hBase(lk[j % lk.length], f, axis), axis).join(""); x += a; });
    b.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}"/><g style="font-size:${f}px">${g}</g></svg>`;
  }
}

/* ---------- 시간 → 날실 ---------- */
function computeCols() {
  computeColsOnly();
  thr.length = 0;
  computeAnchors();
  computeMarks();
}
function computeColsOnly() {
  cols = [];
  let acc = 0;
  entries.forEach((r, i) => {
    if (i) acc += Math.min(CFG.gapCapMin, Math.max(0, (r.at - entries[i - 1].at) / 60000));
    cols.push(Math.floor(acc / CFG.unitMin));
  });
}
// 조직도 한 줄의 실: 띄어쓰기·실에 없는 글자는 빼고 Geodeup 글자를 빈틈 없이 붙여요(글자 폭 그대로 이어 놓음)
const thr = [];
function threadOf(i) {
  if (thr[i]) return thr[i];
  const xs = [], cs = [], js = [];
  let x = 0;
  [...entries[i].t].forEach((ch, j) => { if (!isThread(ch)) return; xs.push(r1(x)); cs.push(ch); js.push(j); x += adv(ch, GF); });
  // 닉네임이 시간축에 정렬(작가 2026-12-09 "닉네임을 그 시간축에 정렬되게"): 닉네임 첫 글자가 남긴 시각의 날실 선(아래 띠 시각 글자와 같은 자리)에서 시작하고,
  // 실은 닉네임 뒤 칸부터. 실이 날실 칸에 맞게 닉네임 자리를 칸 단위(o칸)로 잡음
  const lw = [...(entries[i].n || "익명")].reduce((a, ch) => a + wM(ch), 0);
  const o = Math.ceil((lw + CW * 0.5 + (CW - WT) / 2) / CW);
  return (thr[i] = { xs, cs, js, W: Math.max(CW, Math.ceil(x)), o });
}
const tcol = (i) => cols[i] + threadOf(i).o;       // 실이 시작하는 날실 칸(닉네임 뒤)
const rowEnd = (i) => tcol(i) * CW + threadOf(i).W;
// 판 아래 날짜·시각: 한 시간 단위(정각의 날실 자리)
let marks = [];
function computeMarks() {
  marks = [];
  const N = entries.length;
  if (!N) return;
  const U = CFG.unitMin * 60000, minGap = (11 * 0.528 * FS + CW * 2) / CW;
  let last = -1e9;
  const push = (c, at) => { if (c - last >= minGap) { marks.push({ c, at }); last = c; } };
  for (let i = 0; i < N; i++) {
    const ts = entries[i].at, cs = cols[i], ce = i < N - 1 ? cols[i + 1] : cs + 24 * 60 / CFG.unitMin;
    const d = new Date(ts); if (d.getMinutes() || d.getSeconds() || d.getMilliseconds()) d.setMinutes(60, 0, 0);   // 정각에 남긴 글이면 그 정각도 표기
    for (let t = d.getTime(); ; t += 3600000) { const c = cs + Math.floor((t - ts) / U); if (c >= ce) break; push(c, t); }
  }
}
// 옆으로 움직일 때 판이 따라 내려가는 기준: 글마다 시작 자리. 같은 때 남긴 글이 몰려도 한 줄씩 차례로 내려가게 최소 간격을 둠(최근 글부터 거꾸로)
let anchors = [];
function computeAnchors() {
  const N = entries.length;
  anchors = new Array(N);
  for (let i = N - 1; i >= 0; i--) anchors[i] = i === N - 1 ? cols[i] * CW : Math.min(cols[i] * CW, anchors[i + 1] - CW * 2);
}
const AX = () => FW * 0.32;                         // 판에서 '지금 보는 때'의 자리(왼쪽에서 32%)
// 가로 자리 → 세로 자리: 지금 보는 때의 글 줄이 화면 위쪽 1/3에 오도록
function followY(px) {
  const N = entries.length;
  if (!N) return TOP;
  const wx = AX() - px;
  let kf;
  if (wx >= anchors[N - 1]) kf = 0;
  else if (wx <= anchors[0]) kf = N - 1;
  else {
    let lo = 0, hi = N - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (anchors[m] <= wx) lo = m; else hi = m; }
    kf = (N - 1 - lo) - (wx - anchors[lo]) / (anchors[hi] - anchors[lo]);
  }
  return Math.min(TOP, TOP + FH * 0.3 - kf * CH);
}

/* ---------- GRID: 조직도 ---------- */
// GRID는 확대·축소 없이 옆으로만 움직여요(세로는 followY가 따라감)
function gridBounds() {
  const N = entries.length;
  if (!N) return { x0: AX(), x1: AX() };
  let X1 = 0;
  for (let i = 0; i < N; i++) X1 = Math.max(X1, rowEnd(i));
  const def = AX() - anchors[N - 1];
  return { x0: Math.min(def, FW * 0.92 - X1), x1: AX() - anchors[0] + CW * 12 };
}
function defaultPan() {
  const N = entries.length;
  return { x: N ? AX() - anchors[N - 1] : AX(), y: TOP };
}
// 위아래 가운데: 가로로 화면에 들어오는 후기 줄들(이름표 ~ 실 끝)을 한 덩어리로 보고, 메뉴 아래 ~ 날짜 띠 위의 가운데에 놓음.
// 덩어리가 그 높이보다 크면 지금 보는 때의 줄을 따라가되 덩어리 밖 빈 곳이 보이지 않게 막음
function centerY(px) {
  const N = entries.length;
  if (!N) return TOP;
  const v0 = -px, v1 = FW - px;
  let k0 = -1, k1 = -1;
  for (let k = 0; k < N; k++) {
    const i = N - 1 - k;
    if (cols[i] * CW < v1 && rowEnd(i) > v0) { if (k0 < 0) k0 = k; k1 = k; }
  }
  if (k0 < 0) return followY(px);
  const top = TOP, bot = FH - BH, h = (k1 - k0 + 1) * CH;
  if (h <= bot - top) return Math.round((top + bot) / 2 - (k0 * CH + h / 2));
  return clamp(followY(px), bot - (k1 + 1) * CH, top - k0 * CH);
}
function clampPan(p = pan) {
  const b = gridBounds();
  p.x = clamp(p.x, b.x0, b.x1);
  p.y = centerY(p.x);
  return p;
}
// 끌기·휠: 가로는 바로, 세로는 보이는 줄이 바뀔 때 튀지 않게 부드럽게 따라감
function clampPanSoft() {
  const b = gridBounds();
  pan.x = clamp(pan.x, b.x0, b.x1);
  yTo = centerY(pan.x);
  if (!yLoop.on) { yLoop.on = true; requestAnimationFrame(yLoop); }
}
let yTo = null;
function yLoop() {
  if (yTo == null || view !== "grid" || busy || moving) { yTo = null; yLoop.on = false; return; }
  pan.y += (yTo - pan.y) * 0.16;
  if (Math.abs(yTo - pan.y) < 0.5) { pan.y = yTo; yTo = null; }
  applyPan();
  requestAnimationFrame(yLoop);
}
// 후기 한 줄(씨실)의 그림. 칸 (줄 i, 날실 c)는 (i + c)가 짝수면 씨실이 위(평직). 줄 번호가 아니라 글 번호로 정해서 새 글이 와도 무늬가 안 바뀜
function gridRowSVG(i, weave) {
  const rec = entries[i], chs = [...rec.t], L = chs.length, lk = looksOf(i), c0 = tcol(i), th = threadOf(i), W = th.W;
  const axis = CH / 2, yb = r1(CH / 2 + FS * 0.36);
  const fold = foldText(rec, CH, yb);
  const gy = th.js.map((j) => r1(hBase(lk[j], GF, axis))), gs = th.cs.join("");
  const nm = rec.n || "익명";
  const lbx = -th.o * CW;                            // 이름표 = 남긴 시각의 칸 ~ 실 시작
  const gt = gs ? `<text class="g" x="${th.xs.join(" ")}" y="${gy.join(" ")}">${esc(gs)}</text><text class="g" transform="matrix(1 0 0 -1 0 ${CH})" x="${th.xs.join(" ")}" y="${gy.join(" ")}">${esc(gs)}</text>` : "";
  // 씨실(이 글의 실)은 미색 바탕으로 날실을 덮고 한 가닥으로 이어짐. 평직: (글 번호 + 날실 번호)가 홀수인 날실은 실 위로 지나감
  let ov = "";
  if (!weave) for (let c = c0; (c - c0) * CW + (CW + WT) / 2 <= W; c++) if ((i + c) % 2 === 1) ov += `<i class="ov" style="left:${r1((c - c0) * CW + (CW - WT) / 2)}px"></i>`;
  const cells = `<rect class="pp" x="0" y="0" width="${W}" height="${CH}"/>${gt}`;
  const clip = weave ? `<clipPath id="wv${i}"><rect class="wv" x="0" y="-2" width="0" height="${CH + 4}"/></clipPath>` : "";
  return `<svg width="${W}" height="${CH}">${clip}` +
    // 새로 짜는 줄의 이름표는 쓰는 단 옆 실이 다 내려간 뒤, 짜기 시작할 때 나타나요
    `<g class="lbg"${weave ? ' visibility="hidden"' : ""}><rect class="lbb" x="${r1(lbx)}" y="0" width="${r1(-lbx)}" height="${CH}"/>` +
    `<text class="lb" x="${r1(lbx + (CW - WT) / 2)}" y="${yb}"><tspan class="${rec.n ? "" : "anon"}">${esc(nm)}</tspan></text></g>` +
    `<g${weave ? ` clip-path="url(#wv${i})"` : ""}>${cells}</g></svg>` + ov +
    // 가리키거나 누르면: 실 색 띠가 줄마다(최대 FOLD.cells자) 펼쳐지며 그 위에 글 + 시각
    fold.svg;
}
// 펼친 글: 한 줄 최대 FOLD.cells칸(한글 = 한 칸, 영문·띄어쓰기 = 반 칸)으로 접어 여러 줄로. 띄어쓰기 가까이에서 끊음.
// 첫 줄은 그 후기 줄 자리(높이 CH), 다음 줄부터 그 아래로 내려옴(아래 줄들을 잠시 덮음). 시각은 마지막 줄 끝
// 작가 2026-12-09 "줄을 나누지 말자. 한줄로. 그리고 펼쳐지는 속도는 같게": cells = Infinity(한 줄). 속도 기준 = refCells칸 + 시각 폭이 lineT초
// 2026-12-14 작가 "grid 호버했을때, 부드럽게 펼쳐지는 문제가 아직도 있어": 0.05초마다 약 80px(초당 20번)은 부드럽게 보였음
// → 토막을 1.5배(기준 폭의 1/4, 1080p에서 약 125px), 간격 0.08초(초당 12.5번)로. 짧은 글 3토막 0.32초, 100자 약 14토막 1.2초
// 2026-12-14 다시 "아직도 글 펼쳐지는거 안끊기는데"(Chrome): 띠가 바탕색이 된 뒤로 끊긴 띠 끝이 안 보이고, 0.08초 박자·짧은 글 3토막은 한 번에 쓱 지나가 보였음
// → 한 토막 0.12초(beat), 토막 수 = 띠 폭 / 9칸(3~8토막) → 토막 하나하나가 멈춰 보이게. 짧은 글 0.48초, 긴 글 최대 8토막 1.08초
// 같은 날 "지금은 또 너무 끊기네" → 가운데로: 한 토막 0.1초, 토막 = 7칸 폭, 3~10토막(짧은 글 0.4초, 긴 글 약 1.1초)
const FOLD = { cells: Infinity, gap: 0.08, beat: 0.1, chunk: 7, minSteps: 3, maxSteps: 10 };
const tsW = () => 11 * 0.528 * FS;
function foldText(rec, CH, yb, win = Infinity) {
  const cw = (ch) => CW * (wM(ch) > FS * 0.8 ? 1 : 0.5), lim = FOLD.cells * CW + 0.01;
  const lines = [];
  let cur = [], w = 0;
  for (const ch of [...rec.t]) {
    if (ch === " " && !cur.length) continue;                       // 줄 첫머리 띄어쓰기는 버림
    if (w + cw(ch) > lim && cur.length) {
      let cut = cur.length;
      const sp = cur.map((c) => c.ch).lastIndexOf(" ");
      if (sp >= 0 && cur.length - sp <= 8) cut = sp + 1;            // 끝 가까이 띄어쓰기가 있으면 거기서 끊음
      lines.push(cur.slice(0, cut)); cur = cur.slice(cut); w = cur.reduce((a, c) => a + c.w, 0);
      if (ch === " " && !cur.length) continue;
    }
    cur.push({ ch, w: cw(ch) }); w += cw(ch);
  }
  if (cur.length || !lines.length) lines.push(cur);
  const LH = Math.round(FS * 1.75), x0 = r1(-CW * 0.3);
  const rows = lines.map((ln, j) => {
    let x = 0, xs = [], str = "", cut = [];
    for (const c of ln) { cut.push(x); if (c.ch !== " ") { xs.push(r1(x + (c.w - wM(c.ch)) / 2)); str += c.ch; } x += c.w; }
    while (ln.length && ln[ln.length - 1].ch === " ") x -= ln.pop().w;
    const y = j ? CH + (j - 1) * LH : 0, h = j ? LH : CH, base = j ? r1(y + LH / 2 + FS * 0.36) : yb;
    return { xs, str, w: x, y, h, base, cut };
  });
  const last = rows[rows.length - 1];
  const Wf = r1(Math.max(...rows.map((r) => r.w)) + CW * 0.6);     // 글만의 폭(시각은 띠 밖에 따로 붙음)
  const Wb = win === Infinity ? Wf : win;                           // 띠(창) 폭: 글이 창보다 길면 글이 창 안에서 옆으로 흐름
  const tw = Math.max(CW, Math.floor((Wb - CW * 0.3 + 0.5) / CW) * CW);   // 흐르는 글이 보이는 폭: 띠 왼쪽 여백 뒤, 글자 칸 단위(끝에서 글자가 반쯤 잘리지 않게)
  const over = Wb < Wf && Math.max(...rows.map((r) => r.w)) > tw + 0.5;   // 글이 띠 안에 다 안 들어감 → 흐름
  // 작성 시각은 글과 별개로(작가 2026-12-14 "작성시간은 글 내용과 별개로 붙이자"): 띠 오른쪽 끝 바로 뒤 바탕색 칸에, 글이 흘러도 그 자리에 고정
  const tbW = r1(CW * 0.5 + tsW() + CW * 0.5), tx = r1(x0 + Wb);
  let svg = `<svg class="fsvg" width="${r1(Wb + tbW)}" height="${CH}">`;
  rows.forEach((r, j) => {
    const rtl = j % 2 === 1;                                         // 줄마다 방향을 바꿔 펼침(첫 줄 왼→오)
    const lastRow = j === rows.length - 1, cw = lastRow ? r1(Wb + tbW) : Wb;
    svg += `<clipPath id="fc${rec.at}_${j}"><rect class="fcr" data-x="${x0}" data-w="${cw}" x="${rtl ? r1(x0 + cw) : x0}" y="${r.y - (j ? 0 : 2)}" width="0" height="${r.h + (j ? 0 : 4)}"/></clipPath>` +
      `<g class="full" clip-path="url(#fc${rec.at}_${j})"><rect class="fb" x="${x0}" y="${r.y}" width="${Wb}" height="${r.h}"/>` +
      (over ? `<clipPath id="fx${rec.at}_${j}"><rect x="0" y="${r.y - 2}" width="${tw}" height="${r.h + 4}"/></clipPath><g clip-path="url(#fx${rec.at}_${j})">` : "<g>") +
      `<g class="flow">` + (r.str ? `<text class="m" x="${r.xs.join(" ")}" y="${r.base}">${esc(r.str)}</text>` : "") +
      `</g></g>` +
      (lastRow ? `<rect class="tb" x="${tx}" y="${r.y}" width="${tbW}" height="${r.h}"/><text class="at out" x="${r1(tx + CW * 0.5)}" y="${r.base}">${stamp(rec.at)}</text>` : "") + `</g>`;
  });
  // 흐름 자리: 띠 왼쪽 끝이 늘 글자 경계에 오도록 한 자씩, 마지막은 글 끝이 보이는 자리
  const end = last.w, stops = [];
  if (over) {
    const lastX = Math.max(0, end - tw);
    let fin = lastX;                                                 // 마지막 자리도 글자 경계(시각 끝은 그만큼 더 안쪽에 옴)
    for (const c of rows[0].cut) { if (c >= lastX) { fin = c; break; } if (c > 0) stops.push(c); }
    stops.push(fin);
  }
  return { svg: svg + `</svg>`, Wb, Wf, x0, stops };
}
// 펼치기 직전: 띠(창)를 그 줄 실에 맞춤. 띠 = 실 시작 ~ 실 끝(작가 2026-12-14 "그 실 길이만큼만 확장되게",
// "그 길이는 보는 화면에 상관없이 일정하게"): 화면 위치와 상관없이 늘 같은 길이, 화면 밖으로 이어지는 부분은 판 끝에서 가려짐.
// 글(+ 시각)이 띠보다 길면 다 펼쳐진 뒤 띠 안에서 왼쪽으로 흐름(FLOW)
// 짧거나 중간 글(글 폭 ≤ fitCells칸)은 실보다 길어도 띠가 글 전체만큼(작가 2026-12-14 "글자수 짧거나 중간이면 실 길이 넘더라도 그냥 글자 전부 나오게. 너무 길어지면 글자 옆으로 흐르게")
const FLOW = { fitCells: 40, cell: 0.15, wait: 0.9, hold: 1.6 };   // 한 자씩 끊어 흐름(한글 한 자 = 0.15초), 처음 0.9초·끝 1.6초 멈춤
function refold(el) {
  const i = +el.dataset.i, rec = entries[i];
  if (!rec) return;
  const tW = r1(threadOf(i).W + CW * 0.3), Wf = foldText(rec, CH, 0).Wf;
  const win = Wf - CW * 0.6 <= FLOW.fitCells * CW + 0.5 ? Math.max(tW, Wf) : tW;   // 짧은·중간 글 = 글 전체, 긴 글 = 실 길이(글은 띠 안에서 흐름)
  const f = foldText(rec, CH, r1(CH / 2 + FS * 0.36), win);
  const old = el.querySelector(".fsvg");
  old.insertAdjacentHTML("afterend", f.svg);
  old.remove();
  el._stops = f.stops;                                   // 글이 넘치면 흘러갈 자리들(없으면 흐르지 않음)
}
function flowStart(el) {
  const g = el.querySelector(".fsvg .flow");
  if (!g || !el._stops || !el._stops.length || el._ftl) return;
  // 한 자(한글 한 칸·띄어쓰기 반 칸)씩 끊어 밀림, 걸리는 시간은 밀린 폭에 비례(한 칸 = FLOW.cell초) → 읽는 속도가 일정
  const tl = gsap.timeline({ repeat: -1, delay: FLOW.wait, repeatDelay: FLOW.wait });
  let t = 0, prev = 0;
  for (const p of el._stops) { t += (p - prev) / CW * FLOW.cell; prev = p; tl.set(g, { x: -p }, t); }
  tl.set(g, { x: 0 }, t + FLOW.hold);
  el._ftl = tl;
}
function flowStop(el) {
  if (el._ftl) { el._ftl.kill(); el._ftl = null; }
}
// 펼침·접힘: 가리키거나 누르면 위 줄부터 차례로(0.08초 간격) 줄마다 방향을 바꿔 펼침. 속도(px/초)는 글 길이와 상관없이 같음
// (가장 넓은 한 줄 = 0.3초). 벗어나면 0.5초 기다렸다가 아래 줄부터 접힘(기다리는 동안 다시 가리키면 안 접힘,
// 다 펼쳐지기 전에 벗어나면 바로 접힘). 누른 줄을 다시 눌러 닫거나 다른 줄을 눌러 닫힐 때도 바로 접힘
function syncOpen(el, now = false) {
  if (!el.querySelector(".fcr")) return;
  const on = el.classList.contains("open") || el.matches(":hover");
  if (el._on === on) return;
  // 다 접힌 줄을 새로 펼칠 때만 지금 화면에 맞춰 다시 접음(펼치는 중·접히는 중이면 그 모양 그대로)
  if (on && !el.classList.contains("lift")) refold(el);
  const rs = [...el.querySelectorAll(".fcr")];
  el._on = on;
  const Wb = +rs[0].dataset.w, n = rs.length;
  // 모든 글이 같은 끊김 박자(한 토막 = FOLD.beat초). 토막 수 = 띠 폭 / chunk칸, minSteps~maxSteps
  // GSAP steps(n)은 시간을 n+1칸으로 나눠 n번째 칸에서 끝남 → (n+1)칸 × beat로 둬야 토막 간격이 모두 beat
  const st = clamp(Math.ceil(Wb / (FOLD.chunk * CW)), FOLD.minSteps, FOLD.maxSteps), d = (st + 1) * FOLD.beat;
  const full = rs.every((r) => +r.getAttribute("width") >= Wb - 0.5);
  const wait = on || now || !full ? 0 : 0.5;
  gsap.killTweensOf(rs);
  if (!on) flowStop(el);                                    // 접히는 동안 글은 그 자리에 멈춤
  if (on) el.classList.add("lift");
  rs.forEach((r, j) => {
    const x0 = +r.dataset.x, rtl = j % 2 === 1, order = on ? j : n - 1 - j;
    const to = on ? { x: x0, width: Wb } : { x: rtl ? x0 + Wb : x0, width: 0 };
    gsap.to(r, { attr: to, duration: on ? d : d * 0.75, ease: `steps(${st})`, delay: wait + order * FOLD.gap,
      onComplete: on ? () => { if (el._on) flowStart(el); }
        : order === n - 1 ? () => { if (!el._on) { el.classList.remove("lift"); const g = el.querySelector(".fsvg .flow"); if (g) gsap.set(g, { x: 0 }); } } : undefined });
  });
}
function closeOpen(except) {
  for (const el of gridRows.querySelectorAll(".grow.open")) if (el !== except) { el.classList.remove("open"); syncOpen(el, true); }
}
gridRows.addEventListener("pointerover", (e) => { const el = e.target.closest(".grow"); if (el) syncOpen(el); });
gridRows.addEventListener("pointerout", (e) => {
  const el = e.target.closest(".grow");
  if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) requestAnimationFrame(() => syncOpen(el));
});
const gridEls = new Map();
let weavePending = -1, gridVis = { k0: 0, k1: -1, c0: 0, c1: -1 };
function renderGrid() {
  const N = entries.length, z = zoom;
  const x0 = -pan.x / z, y0 = -pan.y / z, x1 = (FW + SC / 2 - pan.x) / z, y1 = (FH - pan.y) / z;
  const k0 = Math.max(0, Math.floor(y0 / CH) - 2), k1 = Math.min(N - 1, Math.ceil(y1 / CH) + 2);
  const keep = new Set();
  for (let k = k0; k <= k1; k++) {
    const i = N - 1 - k;
    if (rowEnd(i) + CW * 8 < x0 || cols[i] * CW - CW * 2 > x1) continue;
    keep.add(i);
    let el = gridEls.get(i);
    if (!el) {
      el = document.createElement("div");
      el.className = "grow";
      el.dataset.i = i;
      el.style.left = tcol(i) * CW + "px";
      el.style.width = threadOf(i).W + "px";
      el.style.setProperty("--tc", colorOf(i));     // 이 글의 실 색(씨실·펼침 띠)
      el.innerHTML = gridRowSVG(i, i === weavePending);
      gridRows.append(el);
      gridEls.set(i, el);
    }
    if (el._k !== k) { el._k = k; el.style.top = k * CH + "px"; el.style.setProperty("--by", -k * CH + "px"); }
  }
  for (const [i, el] of gridEls) if (!keep.has(i)) { el.remove(); gridEls.delete(i); }
  // 날실: 보이는 날실만. 실 무늬는 판 자리에 고정(끌어도 무늬가 따라 미끄러지지 않게)
  const c0 = Math.floor(x0 / CW) - 1, c1 = Math.ceil(x1 / CW) + 1;
  const blk = 1024, wy0 = Math.floor((y0 - FH) / blk) * blk, wh = Math.ceil((y1 - wy0 + FH) / blk) * blk;
  const need = c1 - c0 + 1;
  while (warpsEl.children.length < need) warpsEl.append(document.createElement("i"));
  while (warpsEl.children.length > need) warpsEl.lastChild.remove();
  for (let c = c0, n = 0; c <= c1; c++, n++) {
    const s = warpsEl.children[n];
    if (s._c !== c) { s._c = c; s.style.left = c * CW + (CW - WT) / 2 + "px"; }
    if (s._y !== wy0 || s._h !== wh) { s._y = wy0; s._h = wh; s.style.top = wy0 + "px"; s.style.height = wh + "px"; s.style.backgroundPositionY = -wy0 + "px"; }
  }
  // 판 아래 날짜·시각(보이는 것만)
  const vis = marks.filter((m) => m.c * CW > x0 - CW * 12 && m.c * CW < x1);
  const key = vis.length ? vis[0].c + ":" + vis.length : "";
  if (taxis._key !== key) {
    taxis._key = key;
    taxis.innerHTML = vis.map((m) => `<span style="left:${r1(m.c * CW + (CW - WT) / 2)}px">${stamp(m.at)}</span>`).join("");
  }
  gridVis = { k0: Math.max(0, Math.floor(y0 / CH)), k1: Math.min(N - 1, Math.floor(y1 / CH)), c0: Math.floor(x0 / CW), c1: Math.floor(x1 / CW) };
}
function applyPan() {
  plane.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
  taxis.style.transform = `translateX(${pan.x}px)`;
  queueRender();
}

/* ---------- ROW: 북의 왕복 ---------- */
let rg = [], rowTotal = 0, xL = 0, xR = 0;
const dirOf = (i) => (i % 2 === 0 ? 1 : -1);          // 짝수 번째 글 = 왼→오, 홀수 = 오→왼
function textLines(texts) {                            // 글이 몇 줄로 접히는지 실제 글자로 재요
  measureEl.style.width = textW() + "px";
  measureEl.replaceChildren(...texts.map((t) => { const d = document.createElement("div"); d.textContent = t || " "; return d; }));
  const out = [...measureEl.children].map((d) => Math.max(1, Math.round(d.getBoundingClientRect().height / LH)));
  measureEl.replaceChildren();
  return out;
}
const textW = () => xR - xL - WW - AW - GAP * 2;
let rowLinesCache = [];
function rowGeom(all = true) {
  // 좌우 여백 맞춤: 왼쪽 식서 ↔ 화면 왼쪽 끝 = 오른쪽 식서 ↔ 쓰는 단 옆 날실(선 자체의 가운데). 꺾이는 실 그림은 재지 않음
  xR = FW - MG - RX; xL = (FW + SC / 2) - (xR + RX * 0.55) + RX * 0.55;
  const N = entries.length;
  if (all) rowLinesCache = textLines(entries.map((r) => r.t));
  else while (rowLinesCache.length < N) rowLinesCache.push(textLines([entries[rowLinesCache.length].t])[0]);
  rg = [];
  let y = 0;
  for (let k = 0; k < N; k++) {
    const i = N - 1 - k, textH = rowLinesCache[i] * LH;
    const axis = Math.round(FS * 0.6 + textH + FS * 0.5 + RF);
    const h = Math.round(axis + RF + FS * 1.1);
    rg.push({ y, axis, h });
    y += h;
  }
  rowTotal = y;
  selv.children[0].style.left = xL - RX * 0.55 - WT / 2 + "px";
  selv.children[1].style.left = xR + RX * 0.55 - WT / 2 + "px";
}
// 그 글의 실 글자(앞뒤 빈칸 뺌)와 글자 자리
function threadSeq(i) {
  const chs = [...entries[i].t], out = [];
  chs.forEach((ch, j) => { if (ch === " " || isThread(ch)) out.push({ ch, j }); });
  while (out.length && out[0].ch === " ") out.shift();
  while (out.length && out[out.length - 1].ch === " ") out.pop();
  return out;
}
function glyphPair(ch, x, y, axis) {                    // 가로 실 한 글자: 글자 + 축 기준 반전본
  return [`<text x="${r1(x)}" y="${r1(y)}">${esc(ch)}</text>`, `<text transform="matrix(1 0 0 -1 0 ${r1(2 * axis)})" x="${r1(x)}" y="${r1(y)}">${esc(ch)}</text>`];
}
function rowLineHTML(k) {
  const N = entries.length, i = N - 1 - k, rec = entries[i], g = rg[k], lk = looksOf(i), dir = dirOf(i);
  const seq = threadSeq(i);
  // 실 조각(.u)은 아래 줄과 이어지는 꺾임부터(아래 → 위) 곧은 줄(북 방향) 순서로 놓아요. 새 줄은 이 순서대로 하나씩 생겨요
  let svg = "", arc = "";
  if (seq.length) {
    // 곧은 줄: 북이 지나가는 방향으로 글의 실을 되풀이해 한 폭을 채움(BI ③ 실을 반복해 늘림)
    let x = dir > 0 ? xL : xR, n = 0;
    for (;;) {
      const { ch, j } = seq[n % seq.length], a = adv(ch, RF);
      if (dir > 0 ? x + a > xR : x - a < xL) break;
      const gx = dir > 0 ? x : x - a;
      if (ch !== " ") svg += `<g class="u">${glyphPair(ch, gx, hBase(lk[j], RF, g.axis), g.axis).join("")}</g>`;
      x += dir * a; n++;
    }
    // 식서에서 꺾임: 이 줄이 시작하는 쪽에서 아래 줄(앞 글)의 끝과 이어져요
    if (k + 1 < N) {
      const lower = g.h + rg[k + 1].axis, cy = (g.axis + lower) / 2, ry = (lower - g.axis) / 2;
      const right = dir < 0, cx = right ? xR : xL, M = 64, pts = [];
      for (let s = 0; s <= M; s++) {                   // 아래 줄 끝 → 바깥으로 둥글게 → 이 줄 시작
        const t = Math.PI / 2 - (Math.PI * s) / M;
        pts.push([cx + (right ? 1 : -1) * RX * Math.cos(t), cy + ry * Math.sin(t)]);
      }
      const acc = [0];
      for (let s = 1; s <= M; s++) acc.push(acc[s - 1] + Math.hypot(pts[s][0] - pts[s - 1][0], pts[s][1] - pts[s - 1][1]));
      let d = 0, n2 = 0, s = 0;
      for (;;) {
        const { ch, j } = seq[n2 % seq.length], a = adv(ch, RF), mid = d + a / 2;
        if (d + a > acc[M]) break;
        while (s < M - 1 && acc[s + 1] < mid) s++;
        const u = (mid - acc[s]) / Math.max(1e-6, acc[s + 1] - acc[s]);
        const px = pts[s][0] + (pts[s + 1][0] - pts[s][0]) * u, py = pts[s][1] + (pts[s + 1][1] - pts[s][1]) * u;
        const ang = Math.atan2(pts[s + 1][1] - pts[s][1], pts[s + 1][0] - pts[s][0]) * 180 / Math.PI;
        if (ch !== " ") arc += `<g class="u" transform="translate(${r1(px)} ${r1(py)}) rotate(${r1(ang)})">${glyphPair(ch, -a / 2, hBase(lk[j], RF, 0), 0).join("")}</g>`;
        d += a; n2++;
      }
    }
  }
  const nm = rec.n ? esc(rec.n) : "익명";
  return `<div class="rt" style="left:${xL}px;width:${xR - xL}px;top:${Math.round(FS * 0.6)}px">` +
    `<span class="who${rec.n ? "" : " anon"}">${nm}</span><span class="t">${esc(rec.t)}</span><span class="at">${stamp(rec.at)}</span></div>` +
    `<svg class="rth" width="${FW}" height="${g.h}">${arc}${svg}</svg>`;
}
const rowEls = new Map();
let rowPending = -1, rowVis = { k0: 0, k1: -1 };
function renderRow() {
  const N = entries.length, y0 = -(TOP + rscroll) - FH * 0.5, y1 = -(TOP + rscroll) + FH * 1.5;
  let lo = 0, hi = N - 1, k0 = N;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (rg[m].y + rg[m].h >= y0) { k0 = m; hi = m - 1; } else lo = m + 1; }
  const keep = new Set();
  for (let k = k0; k < N && rg[k].y <= y1; k++) {
    const i = N - 1 - k;
    keep.add(i);
    let el = rowEls.get(i);
    if (!el || el._k !== k) {
      if (el) el.remove();
      el = document.createElement("div");
      el.className = "rline";
      el._k = k;
      el.style.top = rg[k].y + "px";
      el.style.height = rg[k].h + "px";
      el.style.setProperty("--tc", colorOf(i));     // 이 글의 실 색
      el.innerHTML = rowLineHTML(k);
      if (i === rowPending) { el.querySelector(".rt").style.clipPath = "inset(100% 0 0 0)"; for (const u of el.querySelectorAll(".rth .u")) u.setAttribute("visibility", "hidden"); }
      rowShift.append(el);
      rowEls.set(i, el);
    }
  }
  for (const [i, el] of rowEls) if (!keep.has(i)) { el.remove(); rowEls.delete(i); }
  const vy0 = -(TOP + rscroll), vy1 = vy0 + FH;
  rowVis = { k0: N, k1: -1 };
  for (let k = k0; k < N && rg[k].y <= vy1; k++) if (rg[k].y + rg[k].h >= vy0) { rowVis.k0 = Math.min(rowVis.k0, k); rowVis.k1 = k; }
}
const scrollMin = () => Math.min(0, FH - TOP - rowTotal - MG * 2);
function applyScroll() {
  rowPlane.style.transform = `translateY(${TOP + rscroll}px)`;
  for (const s of selv.children) s.style.backgroundPositionY = TOP + rscroll + "px";
  queueRender();
}

/* ---------- 그리기 ---------- */
let renderQueued = false;
function queueRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(renderNow); } }
function renderNow() {
  renderQueued = false;
  if (view === "grid") renderGrid(); else renderRow();
  updateBars();
}
function renderAll() {
  for (const el of gridEls.values()) el.remove(); gridEls.clear();
  for (const el of rowEls.values()) el.remove(); rowEls.clear();
  looks.length = 0;
  computeCols();
  rowGeom();
  pan = clampPan(defaultPan(), zoom = 1);
  rscroll = 0;
  applyPan(); applyScroll();
}

/* ---------- 스크롤 위치(Deji 자 눈금을 고정 길이 막대로): 막대 전체 = 처음 글 ~ 지금, 진한 구간 = 화면에 보이는 범위.
   글이 늘어도 막대 길이는 그대로이고 진한 구간만 짧아져요. GRID = 아래 날짜 띠(가로), ROW = 왼쪽(세로) ---------- */
// 진한 구간 = 2번 실 한 토막. 양옆 GP만큼 바탕 실(5번)을 비워, 그 토막이 실에서 풀려나온 것처럼 보이게
const GP = 4;
// f = 처음 글 쪽에서 얼마나 왔는지(0~1), w = 화면에 보이는 비율
function setBar(el, f, w, vertical) {
  const L = vertical ? el.clientHeight : el.clientWidth, m = 12;
  const len = Math.max(m, Math.min(L, w * L)), pos = clamp(f, 0, 1) * (L - len);
  el._L = L; el._len = len; el._pos = pos;
  const i = el.firstElementChild;
  if (vertical) { i.style.top = r1(pos - GP) + "px"; i.style.height = r1(len + GP * 2) + "px"; }
  else { i.style.left = r1(pos - GP) + "px"; i.style.width = r1(len + GP * 2) + "px"; }
}
function updateBars() {
  if (view === "grid") {
    const b = gridBounds(), VW = FW + SC / 2, R = b.x1 - b.x0;
    setBar(barX, R > 0 ? (b.x1 - pan.x) / R : 0, VW / (R + VW), false);
  } else {
    const V = FH - TOP, R = -scrollMin();
    setBar(barY, R > 0 ? -rscroll / R : 0, V / (R + V), true);
  }
}
// 막대를 눌러 끌기 = 보통 페이지의 스크롤 막대(작가 2026-12-09 "화면 아래 혹은 왼쪽 부분을 클릭한채로 끌면 빠르게 스크롤되게").
// 진한 토막을 잡으면 그 자리에서, 다른 곳을 누르면 토막 가운데가 그 자리로 와서 끌림. 막대 1px = 판 전체/막대 길이만큼 움직여 빠름
let barDrag = null;
function barSet(el, pos) {
  const f = el._L - el._len > 0 ? clamp(pos / (el._L - el._len), 0, 1) : 0;
  if (el === barX) { const b = gridBounds(); pan.x = b.x1 - f * (b.x1 - b.x0); clampPanSoft(); applyPan(); }
  else { rscroll = f * scrollMin(); applyScroll(); }
}
for (const el of [barX, barY]) el.addEventListener("pointerdown", (e) => {
  if (moving || busy) return;
  e.preventDefault();
  const r = el.getBoundingClientRect(), v = el === barY, p = v ? e.clientY - r.top : e.clientX - r.left;
  const on = p >= el._pos && p <= el._pos + el._len;
  barDrag = { el, v, r0: v ? r.top : r.left, off: on ? p - el._pos : el._len / 2 };
  scrollTo = null; panTo = null;
  document.body.classList.add("bardrag");
  barSet(el, p - barDrag.off);
});
addEventListener("pointermove", (e) => {
  if (!barDrag) return;
  barSet(barDrag.el, (barDrag.v ? e.clientY : e.clientX) - barDrag.r0 - barDrag.off);
});
addEventListener("pointerup", () => { if (barDrag) { barDrag = null; document.body.classList.remove("bardrag"); } });

/* ---------- 판 움직이기: GRID 끌기·휠 = 옆으로 / ROW 끌기·휠 = 위아래 ---------- */
let drag = null, scrollTo = null;
field.addEventListener("pointerdown", (e) => {
  if (moving || busy) return;
  drag = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, rs: rscroll, moved: false, target: e.target };
  scrollTo = null; panTo = null;
  field.classList.add("drag");
});
addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 4) drag.moved = true;
  if (view === "grid") { pan.x = drag.px + dx; clampPanSoft(); applyPan(); }
  else { rscroll = clamp(drag.rs + dy, scrollMin(), 0); applyScroll(); }
});
addEventListener("pointerup", () => {
  if (drag && !drag.moved && view === "grid") {        // 누르면 그 줄을 글로 펼침(다시 누르면 접힘)
    const row = drag.target.closest && drag.target.closest(".grow");
    closeOpen(row);
    if (row) { row.classList.toggle("open"); syncOpen(row, !row.classList.contains("open")); }
  }
  drag = null; field.classList.remove("drag");
});
field.addEventListener("wheel", (e) => {
  e.preventDefault();
  bumpIdle();
  if (moving || busy) return;
  const k = e.deltaMode === 1 ? 40 : 1;
  if (view === "row") {
    scrollTo = clamp((scrollTo ?? rscroll) - e.deltaY * k, scrollMin(), 0);
    if (!scrollLoop.on) { scrollLoop.on = true; requestAnimationFrame(scrollLoop); }
    return;
  }
  // GRID: 휠 = 옆으로(아래로 굴리면 지난 때 쪽 = 왼쪽 위의 옛 글로). 판은 그 때의 줄을 따라 위아래로 맞춰져요
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY, b = gridBounds();
  panTo = clamp((panTo ?? pan.x) + d * k, b.x0, b.x1);
  if (!panLoop.on) { panLoop.on = true; requestAnimationFrame(panLoop); }
}, { passive: false });
let panTo = null;
function panLoop() {
  if (panTo == null || view !== "grid" || busy || moving) { panTo = null; panLoop.on = false; return; }
  pan.x += (panTo - pan.x) * 0.22;
  if (Math.abs(panTo - pan.x) < 0.5) { pan.x = panTo; panTo = null; }
  clampPanSoft(); applyPan();
  requestAnimationFrame(panLoop);
}
function scrollLoop() {
  if (scrollTo == null || view !== "row") { scrollLoop.on = false; return; }
  rscroll += (scrollTo - rscroll) * 0.22;
  if (Math.abs(scrollTo - rscroll) < 0.5) { rscroll = scrollTo; scrollTo = null; }
  applyScroll();
  requestAnimationFrame(scrollLoop);
}

/* ---------- GRID ↔ ROW: 버튼 호버와 같은 문법 — 지금 판이 위 올부터 좌우 번갈아 풀리고 → 새 판이 아래 올부터 좌우 번갈아 짜여요 ---------- */
const VIEWOUT = { rows: 12, sweep: 0.2, steps: 6, gap: 0.03 }, VIEWIN = { rows: 12, sweep: 0.3, steps: 6, gap: 0.045 };
function setView(next) {
  if (moving || busy || next === view) return;
  document.querySelectorAll("#viewMenu button").forEach((b) => b.classList.toggle("on", b.dataset.view === next));
  moving = true;
  scrollTo = null;
  const from = view === "grid" ? gridLayer : rowLayer, to = next === "grid" ? gridLayer : rowLayer;
  weaveClip(from, VIEWOUT, true, () => {
    view = next;
    document.body.classList.toggle("row", next === "row");
    document.body.classList.toggle("grid", next === "grid");
    from.style.clipPath = "";
    to.style.clipPath = "polygon(0 0, 0 0, 0 0)";
    if (next === "grid") { pan = clampPan(defaultPan(), zoom = 1); applyPan(); } else { rscroll = 0; applyScroll(); }
    renderNow();
    weaveClip(to, VIEWIN, false, () => { to.style.clipPath = ""; moving = false; });
  });
}

/* ---------- 쓰는 단 ---------- */
function renderField(k) {
  F[k].text.textContent = F[k].input.value;
  F[k].line.classList.toggle("has", !!F[k].input.value);   // 한 자라도 치면 흐린 안내 글이 숨음
  if (k === "body") updateStrand(true);             // 쓰는 단 옆 실이 같이 쳐짐
  if (k === "name") F.name.line.scrollLeft = 1e6;   // 이름이 길면 끝(치는 자리)이 보이게
}
function focusField(k) {
  cur = k;
  const inp = F[k].input;
  if (document.activeElement !== inp) inp.focus({ preventScroll: true });
  inp.setSelectionRange(inp.value.length, inp.value.length);
  placeShuttle();
}
// 버튼 호버와 같은 문법으로 요소를 드러내거나(짜임) 걷음(풀림). el을 가로 올 rows개로 나눠
//  짜임(out=false): 맨 아래 올부터 gap 간격으로, 아래 첫 올은 왼→오, 다음 올은 오→왼으로 번갈아 steps번 끊어 채움
//  풀림(out=true):  맨 위 올부터 gap 간격으로, 각 올이 짜일 때 출발한 쪽으로 끊어 걷힘
// 덮인 구간들을 한 polygon clip-path로(오른쪽 변 위→아래, 왼쪽 변 아래→위)
function weaveClip(el, { rows: N, sweep, steps, gap }, out, done) {
  const W = Math.round(el.offsetWidth || innerWidth), H = Math.round(el.offsetHeight || innerHeight), clock = { t: 0 };
  const ys = Array.from({ length: N + 1 }, (_, j) => Math.round((j * H) / N));
  const draw = () => {
    const R = [], L = [];
    for (let j = 0; j < N; j++) {
      const k = N - 1 - j, order = out ? j : k;                    // k = 아래에서 몇 번째 올(방향), order = 출발 순서
      const p = Math.min(1, Math.max(0, (clock.t - order * gap) / sweep)), q = Math.floor(p * steps) / steps;
      const w = Math.round((out ? 1 - q : q) * W);
      const l = k % 2 ? W - w : 0, r = k % 2 ? W : w;
      R.push(`${r}px ${ys[j]}px`, `${r}px ${ys[j + 1]}px`); L.unshift(`${l}px ${ys[j + 1]}px`, `${l}px ${ys[j]}px`);
    }
    el.style.clipPath = `polygon(${R.concat(L).join(",")})`;
  };
  draw();
  const T = (N - 1) * gap + sweep;
  return gsap.to(clock, { t: T, duration: T, ease: "none", onUpdate: draw, onComplete: done });
}
// 커서: 지금 칸 글 끝의 세로 막대
function placeShuttle(moved) {
  const f = F[cur], end = f.line.querySelector(".end");
  const r = end.getBoundingClientRect(), box = loom.getBoundingClientRect();
  const x = Math.round(r.left - box.left + WF * 0.06);
  shuttle.style.transform = `translate(${x}px, ${Math.round(r.top - box.top + (r.height - WF) / 2)}px)`;
  shuttle.classList.toggle("rest", !moved);
  clearTimeout(placeShuttle.t);
  if (moved) placeShuttle.t = setTimeout(() => shuttle.classList.add("rest"), 500);
}
// 글에 영문을 치면: 표지 '(영문불가)'가 1.6초 진해지고 커서와 같이 움찔(작가 2026-12-09 "영어라서 안된다고 표기를 해야해" → '표지 (한글) + 칠 때 강조')
const koHint = $("koHint");
let koT = 0;
function warnKo() {
  koHint.classList.remove("warn"); void koHint.offsetWidth; koHint.classList.add("warn");
  clearTimeout(koT); koT = setTimeout(() => koHint.classList.remove("warn"), 1600);
}
function nudge() {
  shuttle.classList.remove("nudge");
  void shuttle.offsetWidth;
  shuttle.classList.add("nudge");
}
shuttle.addEventListener("animationend", (e) => { if (e.animationName === "nudge") shuttle.classList.remove("nudge"); });

let composing = false;
// 한글 조합 중 Tab: 맥 입력기는 Tab 키를 조합 글자가 확정되기 전에 보내요. 그때 바로 칸을 옮기면 마지막 글자가 다음 칸에 들어가요
// (작가 2026-12-09 "닉네임에서 tab을 누르면 바로 내용으로 넘어가게. 지금은 닉네임의 글씨가 내용으로 넘어가") → 확정된 뒤에 옮겨요
let pendingTab = null, pendingTabT = 0;
function flushTab() {
  if (!pendingTab) return;
  const k = pendingTab;
  pendingTab = null; clearTimeout(pendingTabT);
  setTimeout(() => focusField(k), 0);
}
function sanitize(k) {
  const f = F[k], before = f.input.value;
  const flat = before.replace(/\r?\n/g, "");
  // 글에는 영문 알파벳을 받지 않아요(닉네임에만)
  let clean = [...flat].filter((ch) => ALLOWED.test(ch) && !(k === "body" && /[A-Za-z]/.test(ch))).join("");
  let rejected = clean.length !== flat.length;
  if (len(clean) > f.max) { clean = [...clean].slice(0, f.max).join(""); rejected = true; }
  if (clean !== before) { f.input.value = clean; f.input.setSelectionRange(clean.length, clean.length); }
  if (rejected) nudge();
  if (k === "body" && /[A-Za-z]/.test(flat)) warnKo();
}
for (const k of ["name", "body"]) {
  const f = F[k];
  f.input.addEventListener("compositionstart", () => (composing = true));
  f.input.addEventListener("compositionend", () => { composing = false; sanitize(k); renderField(k); placeShuttle(true); flushTab(); });
  f.input.addEventListener("input", () => {
    if (busy) { f.input.value = ""; return; }
    done = false; bumpIdle();
    if (len(f.input.value) > f.max) {            // 조합 중 한 글자 넘침: 조합을 끊고 되돌림
      f.input.value = [...f.input.value].slice(0, f.max).join("");
      if (composing) { composing = false; f.input.blur(); focusField(k); }
      nudge();
    } else if (!composing) sanitize(k);
    renderField(k);
    placeShuttle(true);
  });
  f.input.addEventListener("blur", () => setTimeout(() => {
    const a = document.activeElement;
    if (!a || a === document.body) focusField(cur);
  }, 0));
}

document.addEventListener("keydown", (e) => {
  if (cover.on) {                                       // 표지: 아무 키나 누르면 풀림. 글자 키는 그대로 닉네임 칸에 쳐져요
    openCover();
    if (e.key.length !== 1 && !(e.isComposing || e.keyCode === 229)) { e.preventDefault(); return; }
  }
  if (erasing) stopErase();
  bumpIdle();
  if (busy) { e.preventDefault(); return; }
  const composingKey = e.isComposing || e.keyCode === 229;
  if (e.key === "Tab" || e.code === "Tab") {
    e.preventDefault();
    const to = cur === "name" ? "body" : "name";
    if (composingKey || composing) {                   // 조합 중: 이 칸에 글자가 확정된 뒤(compositionend) 옮김
      pendingTab = to; clearTimeout(pendingTabT);
      pendingTabT = setTimeout(() => {                 // 확정 신호가 안 오면 0.3초 뒤 이 칸에서 조합을 끊고 옮김
        if (!pendingTab) return;
        if (composing) { composing = false; F[cur].input.blur(); }
        flushTab();
      }, 300);
      return;
    }
    focusField(to); return;
  }
  if (e.key === "Enter" && !composingKey) {
    e.preventDefault();
    if (cur === "name") { focusField("body"); return; }   // 닉네임이 비어도 넘어감(익명으로 남음)
    trySubmit();
    return;
  }
  if (e.key === "Backspace" && !composingKey && cur === "body" && !F.body.input.value) {
    e.preventDefault(); focusField("name"); return;
  }
  if (!composingKey && e.key.length === 1 && !e.metaKey && !e.ctrlKey && len(F[cur].input.value) >= F[cur].max) {
    e.preventDefault(); nudge(); return;
  }
  if (e.key === "Escape") clearFields();                // 운영자용: 치던 글 비우기
}, true);

// 버튼은 누르는 순간 처리하고, 입력 칸 포커스는 잃지 않게
addEventListener("pointerdown", (e) => {
  if (cover.on) { e.preventDefault(); e.stopPropagation(); openCover(); return; }   // 표지: 누르면 풀리기만 함
  bumpIdle();
  if (erasing) stopErase();
  const b = e.target.closest("button");
  if (b) {
    e.preventDefault();
    if (b.dataset.view) setView(b.dataset.view);
    if (b.dataset.act === "done") trySubmit();
    if (b.dataset.act === "home") goHome(false);
    if (b.dataset.tone) setTone(b.dataset.tone);
    return;
  }

  e.preventDefault();
  if (e.target.closest("#nameLine")) return focusField("name");
  if (e.target.closest("#sheet")) return focusField(cur === "name" && !e.target.closest("#bodyLine") ? "name" : "body");
  F[cur].input.focus({ preventScroll: true });
});


// 완료(Enter와 같음): 글은 있어야 해요(없으면 글 칸으로 가서 커서가 움찔). 닉네임이 비면 익명으로 남아요
function trySubmit() {
  if (busy) return;
  if (!F.body.input.value.trim()) { focusField("body"); return nudge(); }
  if (moving) return nudge();
  submit();
}

function clearFields() {
  draftColor = null; markTone();
  if (toneTl) { toneTl.kill(); toneTl = null; }
  for (const k of ["name", "body"]) { F[k].input.value = ""; renderField(k); }
  focusField("name");
}

/* ---------- Enter: 판에 더하기 ---------- */
function load() { try { return JSON.parse(localStorage.getItem(CFG.storeKey)) || []; } catch { return []; } }
function save(rec) {
  const all = load();
  all.push(rec);
  localStorage.setItem(CFG.storeKey, JSON.stringify(all));
  return all;
}
function linesOf(el, lh) { return Math.max(1, Math.round(el.getBoundingClientRect().height / lh)); }

function submit() {
  busy = true;
  scrollTo = null;
  // s = 쓰기 시작한 시각(쓰는 단 옆 실과 판의 실이 같은 모양이 되게)
  const rec = { n: F.name.input.value.trim(), t: F.body.input.value.trim(), at: Date.now(), s: draftSeed || Date.now(), c: draftColor || pickColor() };
  draftColor = null; markTone();
  entries = save(rec);
  shuttle.style.visibility = "hidden";
  closeOpen();

  // 쓰는 단(영수증 웹처럼): 옆 실이 글자 한 칸씩 끊어 아래로 내려가 화면 밖으로 사라지고, 그동안 글과 이름이
  // 오른쪽에서 왼쪽으로(친 거꾸로: 글 끝 → 글 처음 → 이름 끝 → 이름 처음) 한 자씩 지워짐. 둘이 같이 끝나게 속도를 맞춤 → 그다음 왼쪽 판에 생김
  const y0 = (() => { const m = /translateY\((-?[\d.]+)px\)/.exec(strandIn.style.transform); return m ? +m[1] : 0; })();
  const n = Math.max(1, Math.ceil((FH - MG - y0) / FT)), STEP = 0.05, D = n * STEP;
  const tl = gsap.timeline();
  const sy = { k: 0 };
  tl.to(sy, { k: n, duration: D, ease: `steps(${n})`, onUpdate: () => { strandIn.style.transform = `translateY(${y0 + sy.k * FT}px)`; } }, 0);
  const bodyCh = [...F.body.text.textContent], nameCh = [...F.name.text.textContent], total = bodyCh.length + nameCh.length;
  if (total) {
    const er = { k: 0 };
    tl.to(er, { k: total, duration: D, ease: `steps(${total})`, onUpdate: () => {
      const gone = Math.round(er.k), b = Math.max(0, bodyCh.length - gone), nm = Math.max(0, nameCh.length - Math.max(0, gone - bodyCh.length));
      F.body.text.textContent = bodyCh.slice(0, b).join("");
      F.name.text.textContent = nameCh.slice(0, nm).join("");
    } }, 0);
  }
  tl.add(() => {
    for (const k of ["name", "body"]) { F[k].input.value = ""; renderField(k); }
  }, D);

  const N = entries.length, i = N - 1, t0 = D, MOVE = 0.8;
  computeCols();
  rowGeom(false);                                   // 두 보기의 자리는 늘 같이 맞춰 둬요
  if (view === "grid") {
    // 조직도: 앞 줄들이 한 줄씩 내려가고, 맨 위에 새 씨실이 왼쪽부터 한 칸씩(북이 지나가며) 짜여요
    weavePending = i;
    const to = clampPan(defaultPan(), 1), p = { ...pan, z: zoom };
    gsap.set(gridRows, { y: -CH });
    queueRender();
    tl.to(gridRows, { y: 0, duration: MOVE, ease: "power3.inOut" }, t0);
    tl.to(p, { x: to.x, y: to.y, z: 1, duration: MOVE, ease: "power3.inOut", onUpdate: () => { pan = { x: p.x, y: p.y }; zoom = p.z; applyPan(); } }, t0);
    const th = threadOf(i), L = Math.max(1, th.cs.length), w = { v: 0 };
    tl.add(() => { const g = gridEls.get(i) && gridEls.get(i).querySelector(".lbg"); if (g) g.removeAttribute("visibility"); }, t0 + MOVE);
    tl.to(w, { v: L, duration: clamp(0.3 + L * 0.025, 0.5, 2.4), ease: `steps(${L})`, onUpdate: () => {
      const r = gridEls.get(i) && gridEls.get(i).querySelector(".wv");
      if (r) r.setAttribute("width", w.v >= th.cs.length ? th.W : th.xs[Math.round(w.v)]);
    } }, t0 + MOVE);
    tl.add(() => {
      weavePending = -1;
      const el = gridEls.get(i);
      if (el) el.innerHTML = gridRowSVG(i, false);
      gsap.set(gridRows, { clearProps: "transform" });
    });
  } else {
    // 북의 왕복: 앞 줄들이 내려가고, 새 줄의 실이 아래 줄과 이어지는 식서 꺾임에서부터 생겨 위로 돌아 올라온 뒤 북 방향으로 지나가고, 그다음 글이 놓여요
    rowPending = i;
    gsap.set(rowShift, { y: -rg[0].h });
    queueRender();
    const p = { s: rscroll };
    tl.to(p, { s: 0, duration: MOVE, ease: "power3.inOut", onUpdate: () => { rscroll = p.s; applyScroll(); } }, t0);
    tl.to(rowShift, { y: 0, duration: MOVE, ease: "power3.inOut" }, t0);
    const lines = rowLinesCache[i] + 1, RT = lines * 0.08, TH = 1.2;
    tl.add(() => {
      const el = rowEls.get(i);
      if (!el) return;
      const us = [...el.querySelectorAll(".rth .u")], o = { k: 0 };
      let shown = 0;
      // 끊어서(작가 2026-12-09 "row에서도 실 연결되는 애니메이션을 너무 부드럽게 말고, 끊기게"): 조각 하나씩이 아니라
      // 0.05초(GRID 펼침과 같은 박자)마다 한 덩어리씩. 실 조각이 100개 넘어 하나씩이면 12ms마다라 부드럽게 보였음
      const J = Math.min(us.length, Math.round(TH / 0.05));
      if (us.length) gsap.to(o, { k: J, duration: TH, ease: "none", onUpdate: () => {
        const want = Math.ceil((Math.floor(o.k + 1e-6) / J) * us.length);
        while (shown < want) us[shown++].removeAttribute("visibility");
      } });
      // 닉네임·글·시각은 아래 줄부터 위로 생겨요(작가 2026-12-09 "row에서 닉네임과 내용이 나타나는 것이 아래에서 위로 생기게 하자")
      gsap.to(el.querySelector(".rt"), { clipPath: "inset(0% 0 0 0)", duration: RT, ease: `steps(${lines})`, delay: TH });
    }, t0 + MOVE);
    tl.add(() => {
      rowPending = -1;
      const el = rowEls.get(i);
      if (el) { gsap.set(el.querySelector(".rt"), { clearProps: "clipPath" }); for (const u of el.querySelectorAll(".rth .u")) u.removeAttribute("visibility"); }
      gsap.set(rowShift, { clearProps: "transform" });
    }, t0 + MOVE + RT + TH + 0.05);
  }
  tl.add(() => {
    busy = false;
    done = true;                                   // 완료한 뒤: 10초 동안 아무 입력이 없으면 처음으로
    shuttle.style.visibility = "";
    focusField("name");
    bumpIdle();
  });
}

/* ---------- 처음으로: 쓰는 중 30초, 완료한 뒤 10초 동안 입력이 없거나 [ 처음으로 ]를 누르면.
   치던 글을 비우고(시간이 다 돼서면 한 자씩 지움), 판은 기본 화면 ROW의 맨 위로 ---------- */
let idleTimer = 0, erasing = false, eraseTimer = 0;
function bumpIdle() {
  clearTimeout(idleTimer);
  const empty = !F.name.input.value && !F.body.input.value;
  idleTimer = setTimeout(onIdle, (done && empty ? CFG.doneSec : CFG.idleSec) * 1000);
}
function onIdle() {
  if (cover.on) return;
  if (busy || moving) return bumpIdle();
  goHome(true);
}
function goHome(slow) {
  if (busy) return;
  stopErase();
  done = false;
  scrollTo = null; panTo = null;
  closeOpen();
  if (view !== "row" && !moving) setView("row");
  else if (view === "row") { const p = { s: rscroll }; gsap.to(p, { s: 0, duration: 1.2, ease: "power2.inOut", onUpdate: () => { rscroll = p.s; applyScroll(); } }); }
  if (!slow || (!F.name.input.value && !F.body.input.value)) { clearFields(); return showCover(true); }
  erasing = true;
  const step = () => {
    const k = F.body.input.value ? "body" : F.name.input.value ? "name" : null;
    if (!k) { erasing = false; focusField("name"); return showCover(true); }
    cur = k;
    F[k].input.value = [...F[k].input.value].slice(0, -1).join("");
    renderField(k); placeShuttle(true);
    eraseTimer = setTimeout(step, 50);
  };
  step();
}
function stopErase() { clearTimeout(eraseTimer); erasing = false; }

/* ---------- 표지: 처음 켤 때·처음으로 때 화면 전체를 덮음(작가 2026-12-13 "처음 웹을 본 관객이 방명록임을 인지하게",
   2026-12-14 "방명록이 쌓인다는 것이 드러나서, 처음에는 아무것도 없다가, 어떤 사람이 어떤 방명록을 남기는지에 따라서 다른 결과물이 나오게" → '글자 = 조직도') ----------
   Geodeup2 한글은 6×6 모듈 칸(가로 막대 = 씨실, 세로 막대 = 날실, 점 = 교차)이라 글자 자체가 짜기 표(조직도)다.
   방문객이 쓴 글자를 차례로 조직도로 읽어 그 사람의 천 조각을 짬(자카드 카드처럼): 모듈이 찬 칸 = 씨실(그 사람 색)이 위, 빈 칸 = 날실이 위.
   한 글자 = 6올 × 6날실(숫자·기호는 폭만큼 1~2날실), 띄어쓰기 = 평직 3날실. 한 사람 = 6올 띠 하나, 길이 = 글 길이(화면 폭을 넘으면 다음 띠로 이어 짬).
   띠는 사람마다 붙는 쪽이 번갈아(오래된 쪽부터 짝수 = 왼쪽 식서, 홀수 = 오른쪽 식서, 무늬 방향은 그대로), 글이 끝난 뒤는 안 짠 날실 그대로 → 천의 가장자리가 글 길이대로 들쭉날쭉.
   → 같은 글이면 같은 무늬, 다른 글이면 다른 무늬. 처음엔 빈 날실만, 남길 때마다 아래부터 쌓여 화면을 채우고, 다 차면 칸이 작아지고(COVER.cMin까지), 그래도 넘치면 오래된 띠부터 아래로 감겨 나감.
   제목 '방명록'은 바탕색 라벨로 얹음(빈 날실이 넉넉하면 그 가운데, 아니면 화면 가운데). 정지 캔버스에 한 번 그림 */
const COVER = { use: /[?&]cover\b/.test(location.search), flow: "stream", cMax: 0.011, cMin: 2, warpA: "#7dcbd5", warpB: "#9eb4dd" };   // 칸 최대 크기(화면 높이 비율)·최소(px), 날실 색 = 그래픽팀 5번 실의 두 색
const cover = { el: $("cover"), cv: $("cvCloth"), on: COVER.use, tw: null };
// 표지 뺀 판(작가 2026-12-14 "일단 표지 뺀 버전으로 만들어보자"): 기본은 표지 없음, 주소 끝에 ?cover를 붙이면 표지가 다시 나옴
if (!COVER.use) cover.el.classList.remove("on");
// 글자 → 조직도(6행 × n열, 1 = 씨실이 위). Geodeup2 모듈 가운데(em): 가로·세로 0.0875 + 0.16k (뒤 세 칸은 0.5875부터), 세로는 기준선 기준 −0.31em부터
const DRAFT = new Map();
const MOD = [0.0875, 0.2475, 0.4075, 0.5875, 0.7475, 0.9075], MODY = [-0.31, -0.15, 0.01, 0.19, 0.35, 0.51];
function draftOf(ch) {
  if (DRAFT.has(ch)) return DRAFT.get(ch);
  let d;
  if (ch === " ") d = null;                             // 띄어쓰기: 평직
  else {
    const S = 100, cv = document.createElement("canvas"); cv.width = S * 1.2; cv.height = S * 1.2;
    const g = cv.getContext("2d"); g.font = `${S}px "Geodeup2"`; g.fillStyle = "#000";
    const by = S * 0.4, aw = g.measureText(ch).width / S;
    g.fillText(ch, 0, by);
    const px = g.getImageData(0, 0, cv.width, cv.height).data;
    const n = aw > 0.9 ? 6 : Math.max(1, Math.round(aw / 0.16));
    // 모듈 가운데 둘레(±0.05em)에 획이 있으면 찬 칸(가운데가 빈 고리·육각 모듈도 찬 칸으로)
    const hit = (cx, cy) => { for (let dy = -5; dy <= 5; dy += 5) for (let dx = -5; dx <= 5; dx += 5) if (px[(Math.round(cy + dy) * cv.width + Math.round(cx + dx)) * 4 + 3] > 128) return 1; return 0; };
    d = MODY.map((my) => MOD.slice(0, n).map((mx) => hit(mx * S, by + my * S)));
  }
  DRAFT.set(ch, d);
  return d;
}
function buildCover() {
  const vw = innerWidth, vh = innerHeight, k = DPR(), r = document.documentElement.style;
  // 사람마다(오래된 글부터) 조직도 열을 이어 붙임: cols[j] = 6행 비트(평직이면 null)
  const people = [];
  for (let i = 0; i < entries.length; i++) {
    const chs = [...entries[i].t].filter((ch) => ch === " " || isThread(ch));
    if (!chs.some((ch) => ch !== " ")) continue;
    const cols = [];
    for (const ch of chs) {
      const d = draftOf(ch);
      if (!d) { cols.push(null, null, null); continue; }
      for (let j = 0; j < d[0].length; j++) cols.push(d.map((row) => row[j]));
    }
    people.push({ cols, c: colorOf(i) });
  }
  // 띠 나누기: band = 사람마다 띠(붙는 쪽 번갈아), stream = 모두가 한 천을 이어 짬(앞사람 글이 끝난 자리에서 다음 사람이 이어 받음, 사람 경계 = 색 바뀜)
  const layout = (across) => {
    const rows = [];                                     // rows[0] = 맨 아래(가장 오래된) 띠: [{ j, col, c, jj }]
    if (COVER.flow === "stream") {
      let row = [], j = 0;
      for (const p of people) p.cols.forEach((col, jj) => {
        row.push({ j, col, c: p.c, jj }); if (++j === across) { rows.push(row); row = []; j = 0; }
      });
      if (row.length) rows.push(row);
    } else people.forEach((p, pi) => {
      for (let b = 0; b * across < p.cols.length; b++) {
        const len = Math.min(across, p.cols.length - b * across), j0 = pi % 2 ? across - len : 0;
        rows.push(Array.from({ length: len }, (_, jj) => ({ j: j0 + jj, col: p.cols[b * across + jj], c: p.c, jj })));
      }
    });
    return rows;
  };
  // 칸 크기: 다 들어가는 가장 큰 칸(최대 cMax, 최소 cMin). 그래도 넘치면 오래된 띠부터 아래로 감겨 나감
  const cMax = Math.max(COVER.cMin, Math.round(vh * COVER.cMax));
  let c = cMax, across = Math.floor(vw / c), rows = layout(across);
  while (c > COVER.cMin && rows.length * 6 * c > vh) { c--; across = Math.floor(vw / c); rows = layout(across); }
  rows = rows.slice(Math.max(0, rows.length - Math.floor(vh / (6 * c))));
  const nb = rows.length, H = nb * 6 * c, top = vh - H;
  const cv = cover.cv;
  cv.width = vw * k; cv.height = vh * k; cv.style.width = vw + "px"; cv.style.height = vh + "px";
  const g = cv.getContext("2d");
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, vw, vh);
  const x0 = Math.floor((vw - across * c) / 2), tw = Math.max(1, c * 0.72), tg = (c - tw) / 2;
  const warpCol = (j) => (j % 2 ? COVER.warpB : COVER.warpA);
  // 날실을 위에서 바닥까지(글이 안 닿은 자리 = 아직 안 짠 날실)
  for (let j = 0; j < across; j++) { g.fillStyle = warpCol(j); g.fillRect(x0 + j * c + tg, 0, tw, vh); }
  // 짠 칸: 칸 사이 틈을 조금 어둡게(실과 실 사이) 깔고, 칸마다 위에 오는 실 한 토막(1 = 씨실, 0 = 날실)
  rows.forEach((row, ri) => {
    const y0 = top + (nb - 1 - ri) * 6 * c;
    g.fillStyle = "rgba(0,0,0,.14)"; g.fillRect(x0 + row[0].j * c, y0, row.length * c, 6 * c);
    for (const { j, col, c: color, jj } of row) for (let t = 0; t < 6; t++) {
      const x = x0 + j * c, y = y0 + t * c;
      if (col ? col[t] === 1 : (jj + t) % 2 === 0) { g.fillStyle = color; g.fillRect(x, y + tg, c, tw); }   // 띄어쓰기는 평직
      else { g.fillStyle = warpCol(j); g.fillRect(x + tg, y, tw, c); }
    }
  });
  // 제목(바탕색 라벨): 빈 날실이 넉넉하면 그 가운데, 아니면 화면 가운데
  const tf = Math.round(vh * 0.12);
  r.setProperty("--cvf", tf + "px");
  r.setProperty("--cvy", Math.round(top >= tf * 2.4 ? top / 2 : vh / 2) + "px");
}
function openCover() {
  if (!cover.on || cover.tw) return;
  cover.tw = weaveClip(cover.el, VIEWOUT, true, () => {
    cover.on = false; cover.tw = null;
    cover.el.classList.remove("on"); cover.el.style.clipPath = "";
    bumpIdle();
  });
  focusField("name");
  bumpIdle();
}
function showCover(animate) {
  if (!COVER.use) return;
  clearTimeout(idleTimer);
  if (cover.tw) { cover.tw.kill(); cover.tw = null; }
  buildCover();
  cover.on = true;
  cover.el.classList.add("on");
  if (!animate) { cover.el.style.clipPath = ""; return; }
  cover.el.style.clipPath = "polygon(0 0, 0 0, 0 0)";
  cover.tw = weaveClip(cover.el, VIEWIN, false, () => { cover.tw = null; cover.el.style.clipPath = ""; });
}

/* ---------- 시각 ---------- */
function tick() { const d = new Date(); $("clock").textContent = `${stamp(d.getTime())}:${pad2(d.getSeconds())}`; }

/* ---------- 버튼 호버(메뉴 버튼): 버튼 바탕에 실이 아래 올부터 한 올씩, 좌우 번갈아 짜여 채워짐 ---------- */
// 올마다 실 색 띠 + 그 안에 바탕색 글자(채워진 만큼만 글자가 뒤집혀 보임). 벗어나면 위 올부터 풀림.
function fills() {
  document.querySelectorAll(".menu button").forEach(b => {
    b.querySelector(".fill")?.remove();
    const br = b.getBoundingClientRect(), em = parseFloat(getComputedStyle(b).fontSize);
    if (!br.height) return;
    // 채움 판은 화면 픽셀 경계에 맞춤(버튼이 소수점 위치에 있으면 올 끝·올 사이가 비침)
    const L = Math.round(br.left), T = Math.round(br.top), dx = L - br.left, dy = T - br.top;
    const w = Math.round(br.right) - L, h = Math.round(br.bottom) - T;
    const n = Math.max(4, Math.round(h / (em * .25))), html = b.innerHTML, pad = getComputedStyle(b).padding;
    const f = document.createElement("span"); f.className = "fill"; f.setAttribute("aria-hidden", "true");
    f.style.cssText = `left:${dx}px;top:${dy}px;width:${w}px;height:${h}px`;
    for (let j = 0; j < n; j++) {
      const y0 = Math.round(j * h / n), y1 = Math.round((j + 1) * h / n), k = n - 1 - j;   // k = 아래에서 몇 번째 올
      const i = document.createElement("i");
      if (k % 2) i.className = "rl";
      i.style.cssText = `top:${y0}px;height:${y1 - y0}px;--in:${k * 35}ms;--out:${j * 35}ms`;
      const lab = document.createElement("b"); lab.className = "lab"; lab.style.cssText = `left:${-dx}px;top:${-dy - y0}px;padding:${pad}`; lab.innerHTML = html;
      i.append(lab); f.append(i);
    }
    b.append(f);
  });
}

// 글 자리 높이 = 처음부터 100자가 들어가는 높이(작가 2026-12-09 "내용 여백이 애초에 100자 기준으로 잡히게").
// 가장 넓게 차는 경우(띄어쓰기 없는 한글 100자)를 지금 글 단 폭에 잠깐 넣어 재고 그 높이를 최소 높이로 둠 → 치는 동안 아래 버튼이 안 움직임
function sizeBody() {
  const col = F.body.line.querySelector(".col"), t = F.body.text, keep = t.textContent;
  col.style.minHeight = "";
  const had = F.body.line.classList.contains("has");
  F.body.line.classList.add("has");
  t.textContent = "가".repeat(CFG.bodyMax);
  const h = col.getBoundingClientRect().height;
  t.textContent = keep;
  F.body.line.classList.toggle("has", had);
  col.style.minHeight = Math.ceil(h) + "px";
}
/* ---------- 시작 ---------- */
async function start() {
  try { await Promise.all([document.fonts.load(`16px "Monoplex KR"`), document.fonts.load(`16px "Geodeup2"`, "가")]); } catch {}
  layout(); sizeBody(); buildSwatches(); fills();
  entries = load();
  renderAll();
  showCover(false);                                  // 새로고침·처음 켤 때: 표지가 바로(등장 연출 없음)
  tick(); setInterval(tick, 1000);
  focusField("name");
  bumpIdle();
}
let resizeT = 0;
addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (busy || moving) return;
    layout(); sizeBody(); renderAll(); buildSwatches(); fills(); if (COVER.use) buildCover();
    strandChars = []; strandIn.replaceChildren(); updateStrand(false);
    placeShuttle();
  }, 150);
});
start();
