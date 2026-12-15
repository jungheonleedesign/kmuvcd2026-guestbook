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
   - 남긴 글은 전부 기록(localStorage, 상한 없음). 15초 동안 아무 조작이 없으면 랜딩으로. */
"use strict";

const CFG = { storeKey: "guestbook-entries", nameMax: 20, bodyMax: 100,
  landSec: 15,       // 조작(키·클릭·휠·스크롤·마우스 움직임)이 아예 없으면 랜딩으로(작가 2026-12-14). 전의 쓰는 중 30초·완료 뒤 10초를 대체
  unitMin: 5,        // 날실 한 가닥 = 5분
  gapCapMin: 60 };   // 한 시간 넘게 아무도 안 쓴 시간(밤 등)은 한 시간으로 줄여요

const $ = (id) => document.getElementById(id);
const taxis = $("taxis"), field = $("field"), gridLayer = $("gridLayer"), plane = $("plane"), warpsEl = $("warps"), gridRows = $("gridRows");
const rowLayer = $("rowLayer"), rowPlane = $("rowPlane"), rowShift = $("rowShift"), selv = $("selv");
const strandIn = $("strandIn"), measureEl = $("measure");
const barX = $("barX"), barY = $("barY"), shuttle = $("shuttle"), loom = $("loom");
const F = {
  name: { input: $("nameIn"), text: $("nameText"), line: $("nameLine"), max: CFG.nameMax },
  body: { input: $("bodyIn"), text: $("bodyText"), line: $("bodyLine"), max: CFG.bodyMax },
};

let BH, FS, WF, MG, FW, FH, LW, SC, CS, FT, T, CW, CH, GF, WT, RF, RX, LH, TOP, WW, AW, GAP, RFS;
let view = "row", cur = "name", done = false;
let busy = false, moving = false;
let entries = [], cols = [];
let pan = { x: 0, y: 0 }, zoom = 1, rscroll = 0;

const len = (s) => [...s].length;
const pad2 = (n) => String(n).padStart(2, "0");
const stamp = (at) => { const d = new Date(at); return `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = (v) => Math.round(v * 10) / 10;
/* ---------- 박자: 던지고 멈추기 (작가 2026-12-14 "지금 grid만 말하는게 아니라, 전체 트랜지션에 대해 말하는거야" → 2번 '던지고 멈추기')
   모든 끊기는 연출이 같은 박자로 움직여요: 북이 지나가듯 BEAT.move초 동안 매끄럽게 나아가다 끝에서 느려지고(power2.out),
   날실이 위아래로 바뀌는 사이 BEAT.hold초 동안 다 같이 멈춤. 한 연출 안에서는 화면의 모든 것이 같은 때 움직이고 같은 때 멈춰요.
   throwEase(n) = 0→1을 n번 던지고 멈추는 GSAP ease(마지막 던짐 뒤에는 안 멈춤), beats(d) = d초에 들어가는 던짐 수
   같은 날 정정 "지금은 부드럽게 가다가 끊기니까. 아까보다 어색해. 그냥 순간이동하듯이 추가되었다가 멈추는게 보기에 더 좋을거같은데"
   → move = 0: 한 덩어리가 순간이동하듯 한 번에 생기고 hold초 멈춤(박자 0.1초). 모든 연출이 이 한 박자를 같이 씀.
   move를 0보다 크게 하면 다시 '매끄럽게 나아가다 멈춤'이 됨
   같은 날 "이것보다 더 부드럽게 못하나? 끊기긴 하되" → 박자 0.1 → 0.06초(초당 약 17번, 0.05초는 전에 '부드럽다'였음), 덩어리도 더 잘게 */
const BEAT = { move: 0, hold: 0.06 };
const beats = (d) => Math.max(1, Math.round(d / (BEAT.move + BEAT.hold)));
function throwEase(n) {
  const seg = BEAT.move + BEAT.hold, T = n * seg - BEAT.hold;
  return (t) => {
    if (t >= 1 || T <= 0) return 1;
    const x = t * T / seg, i = Math.floor(x), u = BEAT.move > 0 ? (x - i) * seg / BEAT.move : 1;
    return (i + (u >= 1 ? 1 : 1 - (1 - u) * (1 - u))) / n;
  };
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ---------- 크기: 화면에 맞춰 ---------- */
function layout() {
  const vw = innerWidth, vh = innerHeight;
  FS = Math.max(12, Math.round(vh * 0.013));
  WF = Math.round(FS * 1.6);
  MG = Math.round(FS * 1.8);
  LW = Math.round(vw * 0.3);
  FT = Math.max(14, Math.round(vh * 0.026));       // 쓰는 단 옆 실 글자(1080px에서 28px → 한 화면 약 37자, 넘치면 위로 감김)
  // 판과 쓰는 단 사이 = 양옆이 나누는 선(5번 날실)인 세로 단, 그 안 가운데에 지금 쓰는 실(작가 2026-12-14 "세로 선을 배치하는 부분을 넣어서 영수증웹처럼 구성하자. 그 양옆에 지금의 나누는 그래픽" → '지금 쓰는 실만')
  // 왼쪽 선 = FW + SC/2(판 오른쪽 끝, 예전 나누는 선 자리 그대로), 오른쪽 선 = 그 + CS, 오른쪽 선 ~ 쓰는 단 = MG × 1.5
  CS = 2 * FT + 2 * Math.round(FT * 0.35);
  SC = 2 * CS + MG;
  FW = vw - LW - MG * 2 - SC;
  FH = vh;
  T = Math.max(6, Math.round(FS * 0.7));
  CW = Math.round(FS * 1.056) + 1;                   // 조직도 칸 = 한글 한 자 폭
  GF = CW;                                           // 조직도 실 글자: 한글 한 자 = 한 칸(Geodeup 한글은 정확히 1em) → 실이 빈틈 없이 붙어요
  CH = Math.round(CW * 2.1);                         // 칸 높이 = 실 한 가닥(글자 + 반전본)이 들어가는 높이
  WT = Math.max(2, Math.round(CW * 0.16));           // 시간 날실 굵기: 가는 선으로(글이 읽히게)
  RF = Math.max(8, Math.round(FS * 0.75));           // ROW 실 글자: 글보다 작게
  RX = Math.round(FS * 2.6);                         // ROW 식서에서 꺾이는 너비
  // ROW 글 크기 = 기본 글자 그대로(작가 2026-12-14 "row의 글자는 왜 커졌지? 이거는 원래대로 복구해놔" — 1.25배로 키웠던 것을 되돌림)
  RFS = FS + 0.8 * 96 / 72;   // ROW·GRID 글자 = 기본 글자 + 0.8pt(1.07px)(작가 2026-12-16 "방명록 왼쪽 레이아웃의 폰트는 약간 키워. 3pt정도만 키워보자" → "2pt다시 줄여. 너무 커" → "row 내용부분 글씨크기를 0.2pt만 줄이고, grid에서도 글자크기를 통일할거야 그 사이즈로")
  LH = Math.round(RFS * 1.45);
  TOP = Math.round(MG * 2.6);
  BH = Math.round(MG + FS * 2.2 + 5 + FS * 0.9);    // 판 아래 띠 높이: 날짜·시각 줄 + 스크롤 막대
  WW = Math.round(RFS * 1.056 * 7);
  AW = Math.round(RFS * 0.528 * 12.5);
  GAP = Math.round(RFS * 1.2);
  // 세로 단 안의 옅은 날실: 실 자리(2FT) 안에 GRID 날실 간격(CW)쯤으로 고르게
  const cw = $("colWarps"), nW = Math.max(2, Math.round((2 * FT) / CW)), sp = (2 * FT) / nW;
  cw.replaceChildren(...Array.from({ length: nW }, (_, k) => { const i = document.createElement("i"); i.style.left = Math.round((k + 0.5) * sp - WT / 2) + "px"; return i; }));
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries({ top: TOP, bh: BH, fs: FS, wf: WF, m: MG, fw: FW, lw: LW, sc: SC, cs: CS, ft: FT, t: T, cw: CW, ch: CH, gf: GF, wt: WT, rf: RF, lh: LH, ww: WW, aw: AW, rfs: RFS }))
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
  return varyLine(100, weave, rnd);                 // 실 모양 값은 늘 100자분(최대 글자 수를 줄여도 예전에 남긴 긴 글의 실이 그대로)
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
const wG = (ch) => wM(ch) * RFS / FS;                                     // GRID 글자(닉네임·펼친 글·시각) 폭 = ROW와 같은 크기(RFS)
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
  else if (!draftSeed) { draftSeed = Date.now(); draftLooks = looksFor(draftSeed); if (!draftColor) { draftColor = pickColor(); markTone(); } strandIn.style.setProperty("--tc", draftColor); }
  const chars = [...v];
  let same = 0;
  while (same < chars.length && same < strandChars.length && chars[same] === strandChars[same]) same++;
  while (strandIn.children.length > same) strandIn.lastChild.remove();
  for (let j = same; j < chars.length; j++) {
    const cell = strandCell(chars[j], draftLooks[j]);
    strandIn.append(cell);
    if (animate && j === chars.length - 1) gsap.fromTo(cell, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 3 * BEAT.move + 2 * BEAT.hold, ease: throwEase(3) });   // 3단을 던지고 멈추며
  }
  strandChars = chars;
  const avail = FH - MG * 2, h = chars.length * FT;                 // 넘치면 위로 감겨요(마지막 글자는 늘 화면 안)
  strandIn.style.transform = h > avail ? `translateY(${avail - h}px)` : "";
}

/* ---------- 실 색 고르기(작가 2026-12-14 "실 색을 선택할 수 있게 해보자. 전환했을때 이미 친 글자가 있다면 색 전환 트랜지션도") ----------
   [ 진청록 ] [ 파랑 ] [ 남색 ] 중 하나를 누르면 그 사람의 실 색. 이미 쳐진 옆 실이 있으면 아래 글자부터 위로 한 자씩 끊어 새 색으로 바뀜
   (색 전환·보기 전환과 같은 '아래에서 위로, 끊기며' 문법). 전환 중에 친 글자는 바로 새 색 */
let toneTl = null;
// 실 색은 늘 하나가 골라져 있음(작가 2026-12-14 "디폴트로 실 색이 선택되어있게 할거야. 아무것도 안쳐도 선택된 표기"):
// 다음 사람 차례가 될 때(시작·완료·처음으로) 바로 앞 글과 다른 색 하나를 정해 견본에 표시. 쓰기 시작하면 그 색으로 쳐짐
function defaultTone() { draftColor = pickColor(); markTone(); }
function markTone() { for (const b of document.querySelectorAll("#tones button")) { b.classList.toggle("on", b.dataset.tone === draftColor); if (b.classList.contains("on")) threadSwatch(b, 0); } }   // 고른 견본은 꿴 실이 빠져나감(고른 것은 호버 없음)
function setTone(c) {
  if (!THREADS.includes(c) || c === draftColor) return;
  if (busy) { draftColor = c; markTone(); return; }   // Enter로 옆 실이 내려가는 중엔 그 실(방금 남긴 글 색)은 그대로, 다음 사람 색만
  const prev = draftColor || getComputedStyle(strandIn).getPropertyValue("--tc").trim();
  draftColor = c; markTone();
  if (toneTl) { toneTl.kill(); toneTl = null; }
  const cells = [...strandIn.children].filter((g) => g.classList.contains("sg"));
  for (const g of cells) if (!g.style.getPropertyValue("--tc")) g.style.setProperty("--tc", prev);   // 아직 옛 색인 글자는 옛 색으로 붙잡아 둠
  strandIn.style.setProperty("--tc", c);
  if (!cells.length) return;
  const D = Math.min(0.05 * cells.length, 0.9), n = beats(D), o = { k: 0 };   // 한 자 0.05초꼴, 길면 0.9초 안에. 던지는 동안 바뀌고 멈춤에 섬
  let done = 0;
  cells.reverse();
  toneTl = gsap.to(o, { k: 1, duration: n * (BEAT.move + BEAT.hold) - BEAT.hold, ease: throwEase(n), onComplete: () => { toneTl = null; },
    onUpdate: () => { const want = Math.ceil(o.k * cells.length - 1e-6); while (done < want) cells[done++].style.removeProperty("--tc"); } });
}

// 색 견본: 그 색 직사각형 + 색 이름을 Geodeup 실로(판의 가로 실과 같은 후가공), 견본 폭만큼 되풀이해 가운데
// 호버 = 색이 왼쪽에서 오른쪽으로 바뀜(바탕색 위 그 색 실 + 그 색 테두리), 실 글자는 움직이지 않음. 실 글자 하나 폭 = 한 번(박자 BEAT).
// 떼면 원래 색이 역시 왼쪽에서 오른쪽으로 돌아옴. 고른 견본은 호버 없음(threadSwatch)
function buildSwatches() {
  // 견본 높이 = 같은 줄 [ 완료 ] 버튼 높이(작가 2026-12-16 "실색 높이를 다른 버튼 높이만큼 올리자"), 폭 = 글자 3.6 → 4배(같은 날 "실 버튼 폭을 약간만 늘리자"), 실 글자 크기는 그대로
  const bh = document.querySelector('.acts [data-act="done"]')?.getBoundingClientRect().height;
  const h = Math.round(bh || FS * 1.5), w = Math.round(FS * 4), f = Math.max(5, Math.round(FS * 1.5 * 0.34)), axis = h / 2, lk = looksFor(1);
  document.querySelectorAll("#tones .sw").forEach((b, bi) => {
    const name = THREAD_NAMES[b.dataset.tone] || "실", cs = [];
    let tw = 0;
    for (let n = 0; ; n++) {
      const ch = name[n % name.length], a = adv(ch, f);
      if (tw + a > w - f * 0.6) break;
      cs.push([ch, a]); tw += a;
    }
    const x0 = (w - tw) / 2;
    let g = "", x = x0;
    cs.forEach(([ch, a], j) => { g += glyphPair(ch, x, hBase(lk[j % lk.length], f, axis), axis).join(""); x += a; });
    b.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><clipPath id="swc${bi}"><rect class="cl" width="0" height="${h}"/></clipPath></defs>`
      + `<rect width="${w}" height="${h}"/><g style="font-size:${f}px">${g}</g>`
      + `<g class="thr" clip-path="url(#swc${bi})"><rect x="1" y="1" width="${w - 2}" height="${h - 2}"/><g style="font-size:${f}px">${g}</g></g></svg>`;
    b._thr?.kill();
    b._sw = { p: 0, w, n: cs.length, cl: b.querySelector(".cl") };
    if (!b._bound) {
      b._bound = true;
      b.addEventListener("pointerenter", () => { if (!b.classList.contains("on")) threadSwatch(b, 1); });
      b.addEventListener("pointerleave", () => threadSwatch(b, 0));
    }
  });
}
function threadSwatch(b, to) {
  // 색만 왼쪽→오른쪽으로 바뀜, 실(글자)은 제자리(작가 2026-12-14 "색이 왼쪽에서 오른쪽으로만 바뀌게 하고, 선자체는 변화 없게").
  // q는 늘기만 함: q mod 2가 0~1이면 바뀐 색이 [0, q·w], 1~2면 원래 색이 왼쪽부터 돌아와 바뀐 색은 [(q−1)·w, w].
  // 가리키면 다음 홀수(다 바뀜), 떼면 다음 짝수(다 돌아옴)까지 → 들어가도 나가도 늘 왼쪽에서 오른쪽
  const S = b._sw;
  if (!S) return;
  const r = S.p % 2, goal = S.p - r + (to ? (r <= 1 ? 1 : 3) : (r === 0 ? 0 : 2));
  if (goal === S.p) return;
  b._thr?.kill();
  const nb = Math.max(1, Math.round((goal - S.p) * S.n));
  const draw = () => {
    const m = S.p % 2, a = m <= 1 ? 0 : (m - 1) * S.w, e = m <= 1 ? m * S.w : S.w;
    S.cl.setAttribute("x", a); S.cl.setAttribute("width", Math.max(0, e - a));
  };
  b._thr = gsap.to(S, { p: goal, duration: nb * (BEAT.move + BEAT.hold) - BEAT.hold, ease: throwEase(nb), onUpdate: draw,
    onComplete: () => { if (S.p % 2 === 0) { S.p = 0; draw(); } } });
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
  const lw = [...(entries[i].n || "익명")].reduce((a, ch) => a + wG(ch), 0);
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
  const axis = CH / 2, yb = r1(CH / 2 + RFS * 0.36);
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
// 같은 날 "2번으로 해보자"(던지고 멈추기): 실제 베틀처럼 북이 지나가는 동안은 매끄럽게(move초, 끝에서 느려짐), 날실이 위아래로 바뀌는 순간은 멈춤(hold초).
// 한 번 던질 때 chunk칸쯤 나아가고, 멈추는 자리는 늘 날실 선 바로 뒤(띠가 날실을 막 덮은 자리). 던지는 수 = minSteps~maxSteps
const FOLD = { cells: Infinity, gap: 0.08, ease: "power2.out", chunk: 5, minSteps: 3, maxSteps: 14 };   // 2026-12-14 더 부드럽게: 7칸·최대 10 → 5칸·최대 14   // 던짐·멈춤 시간은 BEAT
const tsW = () => 11 * 0.528 * RFS;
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
    for (const c of ln) { cut.push(x); if (c.ch !== " ") { xs.push(r1(x + (c.w - wG(c.ch)) / 2)); str += c.ch; } x += c.w; }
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
  const f = foldText(rec, CH, r1(CH / 2 + RFS * 0.36), win);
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
  // 누른 줄이 끝까지 흐르기를 기다리는 중이면(holdOpen) 끝에서 멈추고 그때부터 2초
  tl.call(() => { const f = el._atEnd; if (f) { el._atEnd = null; tl.pause(); f(); } }, null, t);
  tl.set(g, { x: 0 }, t + FLOW.hold);
  el._ftl = tl; el._fend = t;
}
function flowStop(el) {
  el._atEnd = null;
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
  const st = clamp(Math.ceil(Wb / (FOLD.chunk * CW)), FOLD.minSteps, FOLD.maxSteps);
  const full = rs.every((r) => +r.getAttribute("width") >= Wb - 0.5);
  const wait = on || now || !full ? 0 : 0.5;
  gsap.killTweensOf(rs);
  for (const r of rs) if (r._tl) { r._tl.kill(); r._tl = null; }
  if (!on) flowStop(el);                                    // 접히는 동안 글은 그 자리에 멈춤
  if (on) el.classList.add("lift");
  // 멈추는 자리(띠 폭): 날실 선(줄 안 좌표 k·CW + CW/2) 바로 뒤. 띠를 st번에 나눠 고르게 던지되 각 멈춤을 가장 가까운 날실에 붙임
  const stops = (x0) => {
    const out = [];
    for (let k = 1; k < st; k++) {
      const want = x0 + (Wb * k) / st, c = Math.round((want - CW / 2) / CW);
      const w = r1(c * CW + (CW + WT) / 2 - x0);
      if (w > 0 && w < Wb - CW * 0.5 && (!out.length || w > out[out.length - 1] + CW * 0.5)) out.push(w);
    }
    return out.concat(Wb);
  };
  rs.forEach((r, j) => {
    const x0 = +r.dataset.x, rtl = j % 2 === 1, order = on ? j : n - 1 - j;
    const cur = +r.getAttribute("width") || 0, all = [0, ...stops(x0)];
    // 펼침: 지금 폭보다 넓은 멈춤들을 차례로 / 접힘: 지금 폭보다 좁은 멈춤들을 거꾸로(0까지). 접힘은 0.75배 시간
    const seq = on ? all.filter((w) => w > cur + 0.5) : all.filter((w) => w < cur - 0.5).reverse();
    const k = on ? 1 : 0.75;
    const tl = gsap.timeline({ delay: wait + order * FOLD.gap,
      onComplete: on ? () => { if (el._on) { flowStart(el); if (order === n - 1) holdOpen(el); } }
        : order === n - 1 ? () => { if (!el._on) { el.classList.remove("lift"); const g = el.querySelector(".fsvg .flow"); if (g) gsap.set(g, { x: 0 }); } } : undefined });
    seq.forEach((w, q) => {
      // immediateRender: false — 길이 0인 이동(순간이동 박자)은 GSAP가 타임라인 맨 앞이면 바로 그려 버려서,
      // 호버를 떼는 순간 0.5초 유예를 기다리지 않고 끝부분이 먼저 잘렸음(작가 2026-12-14 "호버 뗐을때 끝부분이 갑자기 잘리는 문제")
      tl.to(r, { attr: { x: rtl ? x0 + Wb - w : x0, width: w }, duration: BEAT.move * k, ease: FOLD.ease, immediateRender: false });
      if (q < seq.length - 1) tl.to({}, { duration: BEAT.hold * k });     // 멈춤(개구가 바뀌는 사이)
    });
    r._tl = tl;
  });
}
function closeOpen(except) {
  for (const el of gridRows.querySelectorAll(".grow.open")) if (el !== except) { clearTimeout(el._lt); el._lt = 0; el._atEnd = null; el.classList.remove("open"); syncOpen(el, true); }
}
// 누른 줄: 다 펼쳐진 순간부터 HELD초 그대로 있다가 접힘(작가 2026-12-14 "grid에서 클릭시에 다 펼쳐진 상태로 2초 유지되고 접히게").
// 그때 아직 가리키고 있으면 가리킴으로 펼친 채 남고, 벗어나면 보통 호버처럼 0.5초 뒤 접힘. 펼친 동안은 눌러도 아무 일 없음
const HELD = 2;
// 너무 긴 글(띠 안에서 옆으로 흐르는 글)은 끝까지 흘러간 뒤 그 자리에 멈춘 채 2초(작가 2026-12-14 "너무 긴 글의 경우, 흘러갈때까지 기다리고, 그 이후 2초를 기다려")
function holdOpen(el) {
  if (!el.classList.contains("open") || el._lt || el._atEnd) return;
  const go = () => {
    el._lt = setTimeout(() => {
      el._lt = 0; el.classList.remove("open");
      if (el.matches(":hover")) { if (el._ftl) el._ftl.resume(); return; }   // 아직 가리키면 펼친 채 다시 흐름
      syncOpen(el, true);
    }, HELD * 1000);
  };
  const tl = el._ftl;
  if (!tl) return go();
  const tm = tl.time();
  if (tl.totalTime() > 0 && tm >= el._fend - 1e-3 && tm < el._fend + FLOW.hold - 0.02) { tl.pause(); go(); }   // 이미 끝에 닿아 있음
  else el._atEnd = go;
}
gridRows.addEventListener("pointerover", (e) => { const el = e.target.closest(".grow"); if (el) syncOpen(el); });
gridRows.addEventListener("pointerout", (e) => {
  const el = e.target.closest(".grow");
  if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
  requestAnimationFrame(() => syncOpen(el));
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
  // 여백 = 세로 단을 넣기 전(047b7a4)과 같은 값(작가 2026-12-14 "여백을 너무 줬어 지금은. 이전버전 살펴봐. 그때가 여백은 제일 적당했어").
  // 그때 SC = 2FT + MG였고 식서 ↔ 끝 = SC/2 + MG + 0.45RX(1080p 81.7px). 세로 단으로 SC가 커져도 여백은 그 값으로
  const M = (2 * FT + MG) / 2 + MG + RX * 0.45;
  xL = M + RX * 0.55; xR = (FW + SC / 2) - M - RX * 0.55;
  const N = entries.length;
  if (all) rowLinesCache = textLines(entries.map((r) => r.t));
  else while (rowLinesCache.length < N) rowLinesCache.push(textLines([entries[rowLinesCache.length].t])[0]);
  rg = [];
  let y = 0;
  for (let k = 0; k < N; k++) {
    const i = N - 1 - k, textH = rowLinesCache[i] * LH;
    const axis = Math.round(FS * 0.6 + textH + FS * 0.5 + RF);
    const h = Math.round(axis + RF + FS * 1.1);        // 글과 글 사이(넓혔던 FS*2를 되돌림, 작가 2026-12-14 "row에서 방명록간 간격이 너무 떨어졌어")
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
  // 누르면 그 줄이 펼쳐지고, 가리킴에서 벗어난 뒤 호버(0.5초)보다 2초 더(2.5초) 머물다 접힘. 펼쳐진 줄은 눌러도 접히지 않음
  // (작가 2026-12-14 "grid에서 클릭시에 자동으로 펼쳐지고, 호버보다 2초는 더 유지되고 접히게. 펼쳐진 상태에서는 클릭 막고")
  if (drag && !drag.moved && view === "grid") {
    const row = drag.target.closest && drag.target.closest(".grow");
    if (row && !row.classList.contains("open") && row.querySelector(".fcr")) {   // 누른 줄은 펼친 동안 다시 눌러도 아무 일 없음
      row.classList.add("open"); syncOpen(row);
      // 가리킴으로 이미 다 펼쳐져 있었으면 지금부터 2초(펼치는 중이면 다 펼쳐진 뒤부터)
      const Wb = +row.querySelector(".fcr").dataset.w;
      if (row._on && [...row.querySelectorAll(".fcr")].every((r) => +r.getAttribute("width") >= Wb - 0.5) && !row.querySelector(".fcr")._tl?.isActive()) holdOpen(row);
    }
  }
  drag = null; field.classList.remove("drag");
});
field.addEventListener("wheel", (e) => {
  e.preventDefault();
  bumpIdle();
  if (moving || busy) return;
  const k = e.deltaMode === 1 ? 40 : 1;
  if (view === "row") {
    // 지연 없이: 휠만큼 바로 움직이고, 남은 관성(이번 휠의 30%)만 짧게 미끄러짐(작가 2026-12-14 "지연은 없애고, 관성만 조금 남기자")
    const d = e.deltaY * k;
    rscroll = clamp(rscroll - d, scrollMin(), 0); applyScroll();
    scrollTo = clamp(rscroll - d * 0.3, scrollMin(), 0);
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
  rscroll += (scrollTo - rscroll) * 0.25;           // 관성: 프레임마다 남은 거리의 1/4씩, 1px 안이면 멈춤
  if (Math.abs(scrollTo - rscroll) < 1) { rscroll = scrollTo; scrollTo = null; }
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
  if (ime.k !== null) imeReset();                   // 칸을 옮기거나 누르면 조합 중이던 글자는 확정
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
      const q = Math.min(1, Math.max(0, (clock.t - order * gap) / sweep));
      const w = Math.round((out ? 1 - q : q) * W);
      const l = k % 2 ? W - w : 0, r = k % 2 ? W : w;
      R.push(`${r}px ${ys[j]}px`, `${r}px ${ys[j + 1]}px`); L.unshift(`${l}px ${ys[j + 1]}px`, `${l}px ${ys[j]}px`);
    }
    el.style.clipPath = `polygon(${R.concat(L).join(",")})`;
  };
  draw();
  // 시계 자체를 던지고 멈춤 → 모든 올이 같은 때 나아가고 같은 때 멈춤
  const T = (N - 1) * gap + sweep, n = beats(T);
  return gsap.to(clock, { t: T, duration: n * (BEAT.move + BEAT.hold) - BEAT.hold, ease: throwEase(n), onUpdate: draw, onComplete: done });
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
function nudge() {
  shuttle.classList.remove("nudge");
  void shuttle.offsetWidth;
  shuttle.classList.add("nudge");
}
shuttle.addEventListener("animationend", (e) => { if (e.animationName === "nudge") shuttle.classList.remove("nudge"); });

/* ---------- 한글만 입력(작가 2026-12-14 "영문으로 설정되어있어도, 이 웹에서는 한글로만 무조건 나오게" → "영문불가를 빼고, 한글만 애초에 입력이 되게")
   운영체제 입력 소스(영문/한글)와 상관없이 늘 한글이 나오게, 입력란은 readonly로 두어 운영체제 입력기가 끼어들지 않게 하고
   키의 물리 자리(e.code)를 두벌식 자모로 바꿔 여기서 직접 조합해요. 숫자·기호·띄어쓰기는 자판 그대로, 영문 알파벳은 나오지 않음(닉네임도).
   조합 규칙은 보통 두벌식 입력기와 같음: 겹모음·겹받침, 받침 뒤 모음이 오면 받침이 다음 글자 첫소리로, Backspace는 조합 중이면 자모 하나씩 */
const KO = { KeyQ: "ㅂㅃ", KeyW: "ㅈㅉ", KeyE: "ㄷㄸ", KeyR: "ㄱㄲ", KeyT: "ㅅㅆ", KeyY: "ㅛ", KeyU: "ㅕ", KeyI: "ㅑ", KeyO: "ㅐㅒ", KeyP: "ㅔㅖ",
  KeyA: "ㅁ", KeyS: "ㄴ", KeyD: "ㅇ", KeyF: "ㄹ", KeyG: "ㅎ", KeyH: "ㅗ", KeyJ: "ㅓ", KeyK: "ㅏ", KeyL: "ㅣ",
  KeyZ: "ㅋ", KeyX: "ㅌ", KeyC: "ㅊ", KeyV: "ㅍ", KeyB: "ㅠ", KeyN: "ㅜ", KeyM: "ㅡ" };
const SYM = { Space: "  ", Backquote: "`~", Digit1: "1!", Digit2: "2@", Digit3: "3#", Digit4: "4$", Digit5: "5%", Digit6: "6^", Digit7: "7&", Digit8: "8*", Digit9: "9(", Digit0: "0)",
  Minus: "-_", Equal: "=+", BracketLeft: "[{", BracketRight: "]}", Backslash: "\\|", Semicolon: ";:", Quote: "'\"", Comma: ",<", Period: ".>", Slash: "/?",
  NumpadDecimal: "..", NumpadAdd: "++", NumpadSubtract: "--", NumpadMultiply: "**", NumpadDivide: "//" };
for (let d = 0; d < 10; d++) SYM["Numpad" + d] = `${d}${d}`;
// 한글 말고는 숫자·쉼표·마침표(+ 띄어쓰기)만, 닉네임·글 모두(작가 2026-12-14 "두 웹 모두에서 한글, 쉼표, 마침표, 숫자만 작성되게").
// 영수증 웹 v2와 같은 규칙(print.js ALLOWED = 한글·0-9·띄어쓰기·쉼표·마침표)
const OK_SYM = /^[0-9 ,.]$/;
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ", JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ", JONG = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
const VV = { "ㅗㅏ": "ㅘ", "ㅗㅐ": "ㅙ", "ㅗㅣ": "ㅚ", "ㅜㅓ": "ㅝ", "ㅜㅔ": "ㅞ", "ㅜㅣ": "ㅟ", "ㅡㅣ": "ㅢ" };
const TT = { "ㄱㅅ": "ㄳ", "ㄴㅈ": "ㄵ", "ㄴㅎ": "ㄶ", "ㄹㄱ": "ㄺ", "ㄹㅁ": "ㄻ", "ㄹㅂ": "ㄼ", "ㄹㅅ": "ㄽ", "ㄹㅌ": "ㄾ", "ㄹㅍ": "ㄿ", "ㄹㅎ": "ㅀ", "ㅂㅅ": "ㅄ" };
const TSPLIT = Object.fromEntries(Object.entries(TT).map(([a, b]) => [b, [...a]]));
const isV = (j) => JUNG.includes(j);
// 조합 상태 {c 첫소리, v 가운뎃소리, t 받침} → 화면 글자 한 자
const glyph = (s) => (s.c && s.v ? String.fromCharCode(0xac00 + (CHO.indexOf(s.c) * 21 + JUNG.indexOf(s.v)) * 28 + (s.t ? JONG.indexOf(s.t) : 0)) : s.c || s.v);
const ime = { k: null, s: null, back: [] };        // 조합 중인 칸, 지금 글자 상태, Backspace로 돌아갈 상태들
function imeReset() { ime.k = null; ime.s = null; ime.back = []; }
// 조합 중인 글자가 아직 그 칸 끝에 그대로 있을 때만 이어 감(지우기·비우기 등 다른 곳에서 칸을 바꾸면 조합은 끝난 것으로)
function imeLive(k) {
  if (ime.s && ime.k === k && F[k].input.value.endsWith(glyph(ime.s))) return ime.s;
  imeReset(); return null;
}
function setVal(k, v) {
  const inp = F[k].input;
  inp.value = v; inp.setSelectionRange(v.length, v.length);
  done = false;
  renderField(k); placeShuttle(true);
}
// 새 글자 시작(앞 글자는 확정). 글자 수가 넘치면 이 키는 받지 않고 커서가 움찔
function imeStart(k, head, s, back) {
  if (len(head) + 1 > F[k].max) return nudge();
  ime.k = k; ime.s = s; ime.back = back;
  setVal(k, head + glyph(s));
}
function typeJamo(k, j) {
  const s = imeLive(k), v = F[k].input.value, base = s ? v.slice(0, -1) : v;
  let next = null;
  if (s && isV(j)) {
    if (s.t) {                                       // 받침 + 모음: 받침(겹받침이면 뒤 자음)이 다음 글자 첫소리로
      const sp = TSPLIT[s.t], c = sp ? sp[1] : s.t;
      return imeStart(k, base + glyph({ ...s, t: sp ? sp[0] : null }), { c, v: j }, [{ c }]);
    }
    if (s.c && !s.v) next = { ...s, v: j };
    else if (VV[s.v + j]) next = { ...s, v: VV[s.v + j] };
  } else if (s) {
    if (s.c && s.v && !s.t && JONG.includes(j)) next = { ...s, t: j };
    else if (s.t && TT[s.t + j]) next = { ...s, t: TT[s.t + j] };
  }
  if (next) { ime.back.push(s); ime.s = next; return setVal(k, base + glyph(next)); }
  imeStart(k, s ? v : base, isV(j) ? { v: j } : { c: j }, []);
}
function typeChar(k, ch) {
  imeReset();
  const v = F[k].input.value;
  if (len(v) + 1 > F[k].max) return nudge();
  setVal(k, v + ch);
}
function backspace(k) {
  const s = imeLive(k), v = F[k].input.value;
  if (s) {                                           // 조합 중: 자모 하나만 되돌림
    const p = ime.back.pop();
    if (p) ime.s = p; else imeReset();
    return setVal(k, v.slice(0, -1) + (p ? glyph(p) : ""));
  }
  setVal(k, [...v].slice(0, -1).join(""));
}
for (const k of ["name", "body"]) {
  F[k].input.addEventListener("blur", () => setTimeout(() => {
    const a = document.activeElement;
    if (!a || a === document.body) focusField(cur);
  }, 0));
}

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey) return;                   // 새로고침 등 브라우저·운영체제 단축키는 그대로
  const ko = KO[e.code], sym = SYM[e.code];
  if (cover.on) { e.preventDefault(); return; }         // 랜딩: 키로는 입장 안 됨, [ 방명록 남기기 ]를 눌러야만(작가 2026-12-14 "버튼 클릭해야만 입장 되게")
  if (erasing) stopErase();
  bumpIdle();
  if (busy) { e.preventDefault(); return; }
  if (e.code === "Tab" || e.key === "Tab") { e.preventDefault(); focusField(cur === "name" ? "body" : "name"); return; }
  if (e.code === "Enter" || e.code === "NumpadEnter" || e.key === "Enter") {
    e.preventDefault();
    if (cur === "name") { focusField("body"); return; }   // 닉네임이 비어도 넘어감(익명으로 남음)
    trySubmit();
    return;
  }
  if (e.code === "Escape" || e.key === "Escape") { e.preventDefault(); clearFields(); return; }   // 운영자용: 치던 글 비우기
  if (e.code === "Backspace" || e.key === "Backspace") {
    e.preventDefault();
    if (cur === "body" && !F.body.input.value) { focusField("name"); return; }
    if (F[cur].input.value) backspace(cur);
    return;
  }
  if (!ko && !sym) return;                              // 화살표 등은 아무 일 없음
  e.preventDefault();
  if (e.altKey) return;                                 // Option 글자(ß 등)는 받지 않음
  const sh = e.shiftKey ? 1 : 0;
  if (ko) typeJamo(cur, ko[sh] || ko[0]);
  else if (OK_SYM.test(sym[sh])) typeChar(cur, sym[sh]);
  else nudge();                                         // 그 밖의 기호(! ? ~ 등)는 안 나오고 커서만 움찔
}, true);

// 버튼은 누르는 순간 처리하고, 입력 칸 포커스는 잃지 않게
addEventListener("pointerdown", (e) => {
  if (cover.on) {                                       // 랜딩: [ 방명록 남기기 ]를 눌러야만 입장(배경 클릭은 아무 일 없음)
    e.preventDefault(); e.stopPropagation();
    const go = e.target.closest && e.target.closest(".cvGo button");
    if (go) { press(go); openCover(); }
    return;
  }
  bumpIdle();
  if (erasing) stopErase();
  const b = e.target.closest("button");
  if (b) {
    e.preventDefault();
    // 글이 비어 흐린 [ 완료 ]는 아예 비활성: 누름·호버 없음, 누르면 글 칸으로만(작가 2026-12-16 "방명록에서 완료 흐릴때는 아예 호버도 안되게 비활성화하자")
    if (b.dataset.act === "done" && !F.body.line.classList.contains("has")) return focusField("body");
    if (!b.classList.contains("on")) press(b);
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


// 누름: 버튼이 아래로 내려왔다가 올라옴(작가 2026-12-14 "입체감을 주지 않을거야. 누르면 단순히 버튼이 아래로 내려왔다가 올라오게").
// 떼면 올라오되, 아주 짧게 눌러도 보이게 최소 PRESS_MIN초는 내려가 있음
const PRESS_MIN = 0.1;
function press(b) {
  const t0 = performance.now();
  b.classList.add("down");
  const up = () => {
    removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    setTimeout(() => b.classList.remove("down"), Math.max(0, PRESS_MIN * 1000 - (performance.now() - t0)));
  };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
}

// 완료(Enter와 같음): 글은 있어야 해요(없으면 글 칸으로 가서 커서가 움찔). 닉네임이 비면 익명으로 남아요
function trySubmit() {
  if (busy) return;
  if (!F.body.input.value.trim()) { focusField("body"); return nudge(); }
  if (moving) return nudge();
  submit();
}

function clearFields() {
  defaultTone();
  if (toneTl) { toneTl.kill(); toneTl = null; }
  for (const k of ["name", "body"]) { F[k].input.value = ""; renderField(k); }
  focusField("name");
}

/* ---------- Enter: 판에 더하기 ---------- */
/* ---------- 기록 지킴(작가 2026-12-14 "방명록이 절대 삭제되지 않게 해야해") ----------
   - 이 웹에는 기록을 지우는 길이 없음(상한·삭제·초기화 없음, Esc는 치던 글만 비움).
   - 같은 기록을 세 곳에 둠: localStorage 본(guestbook-entries) + 예비(guestbook-entries-bak) + IndexedDB(guestbook/entries, 글마다 한 칸).
     읽을 때는 셋을 합침(같은 글은 하나로) → 어느 하나가 깨지거나 비어도 나머지에서 되살아남. 시작할 때 IndexedDB에만 남은 글이 있으면 localStorage로 되돌려 씀.
   - 전에는 저장된 값이 한 번 깨지면 읽기가 []가 되고, 다음 글을 저장할 때 기록 전체를 새 글 하나로 덮어썼음 → 깨진 값은 건드리지 않고(따로 보관) 나머지로 이어 씀.
   - 브라우저에 '영구 저장'을 요청(navigator.storage.persist, 브라우저가 공간이 모자랄 때 지우지 않게).
   - 브라우저의 '인터넷 사용 기록 삭제(쿠키 및 사이트 데이터)'를 하면 셋 다 지워짐 → 브라우저 밖은 GitHub 비공개 저장소(아래 ghSync) */
const BAK = CFG.storeKey + "-bak";
const entryId = (r) => `${r.at}|${r.s || ""}|${r.n || ""}|${r.t}`;
function readKey(k) {                                    // 배열이면 배열, 없으면 [], 깨졌으면 null
  let v;
  try { v = localStorage.getItem(k); } catch { return null; }
  if (v == null) return [];
  try { const a = JSON.parse(v); if (Array.isArray(a)) return a; } catch {}
  if (!readKey.kept.has(v)) { readKey.kept.add(v); try { localStorage.setItem(k + "-broken-" + Date.now(), v); } catch {} }   // 깨진 값도 버리지 않고 한 번 따로 남김
  return null;
}
readKey.kept = new Set();
function mergeEntries(...lists) {                        // 합집합(같은 글은 하나), 남긴 순서(at)대로
  const m = new Map();
  for (const l of lists) for (const r of l || []) if (r && typeof r.t === "string" && r.at) { const id = entryId(r); if (!m.has(id)) m.set(id, r); }
  return [...m.values()].sort((a, b) => a.at - b.at);
}
function writeAll(all) {
  const js = JSON.stringify(all);
  for (const k of [CFG.storeKey, BAK]) { try { localStorage.setItem(k, js); } catch (e) { console.warn("기록 저장 실패", k, e); } }
}
function load() { return mergeEntries(readKey(CFG.storeKey), readKey(BAK)); }
const IDB = { db: null };
function idbOpen() {
  return new Promise((res) => {
    try {
      const q = indexedDB.open("guestbook", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("entries", { keyPath: "id" });
      q.onsuccess = () => res((IDB.db = q.result));
      q.onerror = () => res(null);
    } catch { res(null); }
  });
}
function idbPut(list) {
  if (!IDB.db || !list.length) return;
  try { const st = IDB.db.transaction("entries", "readwrite").objectStore("entries"); for (const r of list) st.put({ ...r, id: entryId(r) }); } catch (e) { console.warn("IndexedDB 저장 실패", e); }
}
function idbAll() {
  return new Promise((res) => {
    if (!IDB.db) return res([]);
    try { const q = IDB.db.transaction("entries").objectStore("entries").getAll(); q.onsuccess = () => res(q.result.map(({ id, ...r }) => r)); q.onerror = () => res([]); } catch { res([]); }
  });
}
// GitHub에 저장(작가 2026-12-14 "백업 저장창이 직접 뜨면 안돼" → "그냥 내 깃헙으로 저장되게 할까" + 질문 답: 기록용 비공개 저장소 따로 · 글 하나 남길 때마다 · 1시간 내려받기 없앰):
// 완료할 때마다 기록 전체를 비공개 저장소 GH.repo의 entries.json에 올림(한 줄에 글 하나). 저장 창 없음.
// 쓰기 열쇠(토큰)는 코드에 넣지 않음: 전시 PC에서 Ctrl+Shift+G → 붙여넣기 한 번, 그 PC의 localStorage에만 남음(공개 링크에서는 열쇠가 없어 아무것도 안 함).
// 인터넷이 끊기면 이 PC(세 곳)에 남아 있다가 1분마다·다시 연결될 때 올라감. GitHub에만 있고 이 PC에 없는 글은 PC로 되살림. 미리보기(?demo)에선 안 함
const GH = { repo: "jungheonleedesign/kmuvcd2026-guestbook-data", path: "entries.json", tok: CFG.storeKey + "-gh-token", done: CFG.storeKey + "-gh-n", busy: false, again: false, err: "" };
const ghTok = () => { try { return localStorage.getItem(GH.tok) || ""; } catch { return ""; } };
const b64 = (str) => { const u = new TextEncoder().encode(str); let x = ""; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(x); };
const unb64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
async function ghSync() {
  if (DEMO !== null) return null;
  const tok = ghTok();
  if (!tok) return null;
  if (GH.busy) { GH.again = true; return null; }
  GH.busy = true;
  try {
    const url = `https://api.github.com/repos/${GH.repo}/contents/${GH.path}`;
    const h = { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    for (let tries = 0; tries < 4; tries++) {
      const g = await fetch(url + "?t=" + Date.now(), { headers: h, cache: "no-store" });
      let remote = [], sha;
      if (g.ok) {
        const j = await g.json(); sha = j.sha;
        let txt = j.content ? unb64(j.content) : "";
        if (!txt && j.size) { const r = await fetch(url + "?t=" + Date.now(), { headers: { ...h, Accept: "application/vnd.github.raw+json" }, cache: "no-store" }); if (r.ok) txt = await r.text(); }
        try { const a = JSON.parse(txt || "[]"); if (Array.isArray(a)) remote = a; } catch {}
      } else if (g.status !== 404) throw new Error("읽기 " + g.status);
      const local = mergeEntries(load(), entries), all = mergeEntries(local, remote);
      if (all.length > local.length) {                    // GitHub에만 있던 글 → 이 PC로 되살림
        writeAll(all); idbPut(all);
        if (!busy) { entries = all; looks.length = 0; renderAll(); if (cover.on) buildCover(); }
      }
      if (sha && remote.length === all.length) { try { localStorage.setItem(GH.done, String(all.length)); } catch {} GH.err = ""; return all.length; }
      const text = "[\n" + all.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n";
      const p = await fetch(url, { method: "PUT", headers: h, body: JSON.stringify({ message: `방명록 ${all.length}개`, content: b64(text), ...(sha ? { sha } : {}) }) });
      if (p.ok) { try { localStorage.setItem(GH.done, String(all.length)); } catch {} GH.err = ""; return all.length; }
      if (p.status === 409 || p.status === 422) continue;   // 그사이 파일이 바뀜 → 다시 읽고 합쳐서
      throw new Error("쓰기 " + p.status);
    }
    throw new Error("여러 번 어긋남");
  } catch (e) { GH.err = String(e && e.message || e); console.warn("GitHub 저장 실패(1분 뒤 다시)", e); return false; }
  finally { GH.busy = false; if (GH.again) { GH.again = false; setTimeout(ghSync, 500); } }
}
function ghPending() { return ghTok() && (GH.err || load().length !== (+localStorage.getItem(GH.done) || 0)); }
setInterval(() => { if (ghPending()) ghSync(); }, 60 * 1000);
addEventListener("online", () => { if (ghTok()) ghSync(); });
// 열쇠 넣기: Ctrl+Shift+G(관리용, 화면에 안내 없음). 비운 채 확인 = 그대로, "-" = 지움
addEventListener("keydown", async (e) => {
  if (!(e.ctrlKey && e.shiftKey && e.code === "KeyG")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const v = prompt(`GitHub 열쇠(토큰)를 붙여 넣으세요 — 저장소 ${GH.repo}\n지금: ${ghTok() ? "넣어 둠" : "없음"} · 비우면 그대로, - 를 넣으면 지움`, "");
  if (v == null || !v.trim()) return;
  try { if (v.trim() === "-") { localStorage.removeItem(GH.tok); alert("열쇠를 지웠습니다. GitHub에 올리지 않습니다."); return; } localStorage.setItem(GH.tok, v.trim()); } catch {}
  const n = await ghSync();
  alert(n === false ? `GitHub 저장 실패: ${GH.err}\n열쇠·저장소 이름·인터넷을 확인하세요(이 PC에는 그대로 저장됨).` : `GitHub 연결됨: 기록 ${n}개가 ${GH.repo}에 있습니다.`);
}, { capture: true });
// 시작 때: 영구 저장 요청, IndexedDB와 localStorage를 맞춤(서로 없는 글을 채움). 되살린 글이 있으면 true
async function guardStore() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {}
  await idbOpen();
  const ls = load(), db = await idbAll(), all = mergeEntries(ls, db);
  if (all.length > ls.length || readKey(CFG.storeKey)?.length !== all.length || readKey(BAK)?.length !== all.length) writeAll(all);
  if (all.length > db.length) idbPut(all);
  return all.length > ls.length ? all : null;
}
// 랜딩 미리보기(작가 2026-12-14 "랜딩을 아무것도 안썼을때, 중간까지, 끝까지를 분리해서 만들어보자"):
// 주소 끝 ?demo=0 | half | full → 시험 글로 그 상태의 랜딩을 띄움. 시험 글은 메모리에만(남긴 기록·저장소는 건드리지 않음)
const DEMO = new URLSearchParams(location.search).get("demo");
function demoEntries() {
  const words = ["좋아요", "축하해요", "고생했어요", "멋져요", "재밌었어요", "응원합니다", "과제전", "다음에도", "올게요", "감동", "실이", "이어지는", "전시", "졸업", "색이", "예뻐요", "오늘", "날씨", "다들", "위빙"];
  const names = ["하늘", "민트", "곰", "새벽", "", "지나가던사람", "달", "ㅇㅈ"];
  let r = 7;
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const all = [], t0 = Date.UTC(2026, 11, 16, 1);
  for (let k = 0; k < 600; k++) {
    let t = ""; const n = 3 + Math.floor(rnd() * 10);
    for (let j = 0; j < n && t.length < 90; j++) t += (j ? " " : "") + words[Math.floor(rnd() * words.length)];
    const at = t0 + k * 240000;
    all.push({ n: names[k % names.length], t, at, s: at, c: THREADS[(k + Math.floor(rnd() * 2) + 1) % THREADS.length] });
  }
  if (DEMO === "0") return [];
  if (DEMO === "days" || DEMO === "day1") {               // w 시험용: 사흘(10~18시) 동안 몰렸다 뜸했다 하는 시각(무리 지어 오고, 오후에 붐빔). day1 = 첫날 15시까지
    const out = [], days = DEMO === "day1" ? 1 : 3;
    for (let dd = 0; dd < days; dd++) {
      const open = Date.UTC(2026, 11, 16 + dd, 1), close = open + (DEMO === "day1" ? 5 : 8) * 3600000, busy = [0.7, 1.4, 1.1][dd];
      let t = open + rnd() * 600000;
      while (t < close) {
        const h = (t - open) / 3600000, rate = busy * (0.25 + 1.6 * Math.exp(-(((h - 4.2) / 1.3) ** 2)) + 0.8 * Math.exp(-(((h - 7) / 0.6) ** 2)));   // 오후 2시쯤·5시쯤 붐빔
        const grp = 1 + Math.floor(rnd() * rnd() * 5);     // 무리(1~5명)가 잇달아 씀
        for (let q = 0; q < grp && t < close; q++) { const a = all[out.length % all.length]; out.push({ ...a, at: t, s: t }); t += (0.5 + rnd() * 1.5) * 60000; }
        t += (-Math.log(1 - rnd()) / rate) * 18 * 60000;    // 다음 무리까지(붐빌수록 짧음)
      }
    }
    return out;
  }
  // 천이 몇 올이 되는지 실제로 재서 자름: half = 화면 높이 절반까지, full = 다 찬 뒤로도 글이 더 있는 상태(멈춤 확인용)
  // 랜딩 한 올 = 한 사람: half = 화면 높이 절반까지, full = 다 찬 뒤로도 글이 더 있는 상태(멈춤 확인용)
  const cap = coverGeo().cap, wrap = (m) => all.slice(0, m).filter((r) => [...r.t].some(isThread)).length;
  let m = 1; const want = DEMO === "half" ? Math.ceil(cap / 2) : cap;
  while (m < all.length && wrap(m) < want) m++;
  return all.slice(0, DEMO === "full" ? Math.min(all.length, m + 80) : m);
}
function save(rec) {
  if (DEMO !== null) { entries.push(rec); return entries; }   // 미리보기는 저장하지 않음
  const all = mergeEntries(load(), entries, [rec]);     // 저장소에서 읽은 것 + 지금 화면에 있는 것 + 새 글(어느 쪽이 비어도 줄지 않음)
  writeAll(all);
  idbPut([rec]);
  setTimeout(ghSync, 0);                                 // GitHub에도(열쇠가 있을 때만)
  return all;
}
function linesOf(el, lh) { return Math.max(1, Math.round(el.getBoundingClientRect().height / lh)); }

function submit() {
  busy = true;
  scrollTo = null;
  // s = 쓰기 시작한 시각(쓰는 단 옆 실과 판의 실이 같은 모양이 되게)
  const rec = { n: F.name.input.value.trim(), t: F.body.input.value.trim(), at: Date.now(), s: draftSeed || Date.now(), c: draftColor || pickColor() };
  entries = save(rec);
  defaultTone();                                     // 다음 사람 색(방금 남긴 글과 다른 색). 내려가는 옆 실은 그 글 색 그대로(strandIn --tc는 다음 글을 칠 때 바뀜)
  shuttle.style.visibility = "hidden";
  closeOpen();

  // 쓰는 단(영수증 웹처럼): 옆 실이 글자 한 칸씩 끊어 아래로 내려가 화면 밖으로 사라지고, 그동안 글과 이름이
  // 오른쪽에서 왼쪽으로(친 거꾸로: 글 끝 → 글 처음 → 이름 끝 → 이름 처음) 한 자씩 지워짐. 둘이 같이 끝나게 속도를 맞춤 → 그다음 왼쪽 판에 생김
  const y0 = (() => { const m = /translateY\((-?[\d.]+)px\)/.exec(strandIn.style.transform); return m ? +m[1] : 0; })();
  const n = Math.max(1, Math.ceil((FH - MG - y0) / FT)), nb = beats(n * 0.05), D = nb * (BEAT.move + BEAT.hold) - BEAT.hold, TE = throwEase(nb);
  const tl = gsap.timeline();
  const sy = { k: 0 };
  tl.to(sy, { k: n, duration: D, ease: TE, onUpdate: () => { strandIn.style.transform = `translateY(${y0 + sy.k * FT}px)`; } }, 0);
  const bodyCh = [...F.body.text.textContent], nameCh = [...F.name.text.textContent], total = bodyCh.length + nameCh.length;
  if (total) {
    const er = { k: 0 };
    tl.to(er, { k: total, duration: D, ease: TE, onUpdate: () => {
      const gone = Math.ceil(er.k - 1e-6), b = Math.max(0, bodyCh.length - gone), nm = Math.max(0, nameCh.length - Math.max(0, gone - bodyCh.length));
      F.body.text.textContent = bodyCh.slice(0, b).join("");
      F.name.text.textContent = nameCh.slice(0, nm).join("");
    } }, 0);
  }
  tl.add(() => {
    for (const k of ["name", "body"]) { F[k].input.value = ""; renderField(k); }
  }, D);

  // 앞 줄들이 한 줄 내려가는 것 = 한 번 던짐(나아가다 끝에서 느려지며 섬). 길이는 박자 두 번
  const N = entries.length, i = N - 1, t0 = D + BEAT.hold, nm = 2, MOVE = nm * (BEAT.move + BEAT.hold) - BEAT.hold, SHIFT = throwEase(nm);
  computeCols();
  rowGeom(false);                                   // 두 보기의 자리는 늘 같이 맞춰 둬요
  if (view === "grid") {
    // 조직도: 앞 줄들이 한 줄씩 내려가고, 맨 위에 새 씨실이 왼쪽부터 한 칸씩(북이 지나가며) 짜여요
    weavePending = i;
    const to = clampPan(defaultPan(), 1), p = { ...pan, z: zoom };
    gsap.set(gridRows, { y: -CH });
    queueRender();
    tl.to(gridRows, { y: 0, duration: MOVE, ease: SHIFT }, t0);
    tl.to(p, { x: to.x, y: to.y, z: 1, duration: MOVE, ease: SHIFT, onUpdate: () => { pan = { x: p.x, y: p.y }; zoom = p.z; applyPan(); } }, t0);
    const th = threadOf(i), L = Math.max(1, th.cs.length), w = { v: 0 };
    tl.add(() => { const g = gridEls.get(i) && gridEls.get(i).querySelector(".lbg"); if (g) g.removeAttribute("visibility"); }, t0 + MOVE);
    const nw = beats(clamp(0.3 + L * 0.025, 0.5, 2.4));
    tl.to(w, { v: L, duration: nw * (BEAT.move + BEAT.hold) - BEAT.hold, ease: throwEase(nw), onUpdate: () => {
      const r = gridEls.get(i) && gridEls.get(i).querySelector(".wv");
      if (r) r.setAttribute("width", w.v >= th.cs.length ? th.W : th.xs[Math.floor(w.v)]);
    } }, t0 + MOVE + BEAT.hold);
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
    tl.to(p, { s: 0, duration: MOVE, ease: SHIFT, onUpdate: () => { rscroll = p.s; applyScroll(); } }, t0);
    tl.to(rowShift, { y: 0, duration: MOVE, ease: SHIFT }, t0);
    const lines = rowLinesCache[i] + 1, nth = beats(1.2), TH = nth * (BEAT.move + BEAT.hold), RT = lines * (BEAT.move + BEAT.hold) - BEAT.hold;
    tl.add(() => {
      const el = rowEls.get(i);
      if (!el) return;
      const us = [...el.querySelectorAll(".rth .u")], o = { k: 0 };
      let shown = 0;
      // 끊어서(작가 2026-12-09 "row에서도 실 연결되는 애니메이션을 너무 부드럽게 말고, 끊기게") → 2026-12-14 던지고 멈추기:
      // 던지는 동안 실 조각이 차례로 생기고 멈춤에 섬
      if (us.length) gsap.to(o, { k: 1, duration: TH - BEAT.hold, ease: throwEase(nth), onUpdate: () => {
        const want = Math.ceil(o.k * us.length - 1e-6);
        while (shown < want) us[shown++].removeAttribute("visibility");
      } });
      // 닉네임·글·시각은 아래 줄부터 위로 생겨요(작가 2026-12-09 "row에서 닉네임과 내용이 나타나는 것이 아래에서 위로 생기게 하자")
      gsap.to(el.querySelector(".rt"), { clipPath: "inset(0% 0 0 0)", duration: RT, ease: throwEase(lines), delay: TH });   // 한 줄씩 던지고 멈추며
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

/* ---------- 처음으로: 15초 동안 아무 조작이 없거나(→ 랜딩) [ 처음으로 ]를 누르면.
   치던 글을 비우고(시간이 다 돼서면 한 자씩 지움), 판은 기본 화면 ROW의 맨 위로 ---------- */
let idleTimer = 0, erasing = false, eraseTimer = 0;
function bumpIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(onIdle, CFG.landSec * 1000);
}
// 어떤 조작이든 있으면 15초를 새로 셈(작가 2026-12-14 "스크롤이나 마우스 이동 등 조작이 아예 없을때 15초 이후 랜딩으로 전환되게"). 랜딩이 떠 있을 땐 세지 않음
for (const ev of ["pointermove", "pointerdown", "wheel", "keydown", "touchstart"]) window.addEventListener(ev, () => { if (!cover.on) bumpIdle(); }, { capture: true, passive: true });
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
  else if (view === "row") { const p = { s: rscroll }, nh = beats(1.2); gsap.to(p, { s: 0, duration: nh * (BEAT.move + BEAT.hold) - BEAT.hold, ease: throwEase(nh), onUpdate: () => { rscroll = p.s; applyScroll(); } }); }
  if (!slow || (!F.name.input.value && !F.body.input.value)) { clearFields(); return showCover(true); }
  erasing = true;
  // 한 자씩 지우되 박자대로: 던지는 동안 몇 자(BEAT 한 번 ≈ 0.05초에 한 자꼴)를 지우고 멈춤에 쉼
  const per = Math.max(1, Math.round((BEAT.move + BEAT.hold) / 0.05));
  let q = 0;
  const step = () => {
    const k = F.body.input.value ? "body" : F.name.input.value ? "name" : null;
    if (!k) { erasing = false; focusField("name"); return showCover(true); }
    cur = k;
    F[k].input.value = [...F[k].input.value].slice(0, -1).join("");
    renderField(k); placeShuttle(true);
    q = (q + 1) % per;
    eraseTimer = setTimeout(step, (BEAT.move / per + (q ? 0 : BEAT.hold)) * 1000);
  };
  step();
}
function stopErase() { clearTimeout(eraseTimer); erasing = false; }

/* ---------- 표지: 처음 켤 때·처음으로 때 화면 전체를 덮음(작가 2026-12-13 "처음 웹을 본 관객이 방명록임을 인지하게",
   2026-12-14 "지금 grid에 있는 그래픽을 방명록 표지에 놓는것도 좋을거같아. 그리고, 원래 grid를 복구하고") ----------
   지금 모양(2026-12-14): ROW 실 그림만 — 한 사람 = 한 올, 줄마다 방향을 바꾸고 식서에서 반원으로 꺾여 이어짐, 세로실은 양옆 식서 두 가닥,
   글이 끝없이 되풀이되며 아래로 천천히 흐름(rAF, 올 그림은 캔버스 조각으로 한 번 그려 두고 옮겨 붙임). 가운데 로고 + [ 방명록 남기기 ] */
const COVER = { use: !/[?&]nocover\b/.test(location.search), weftA: 1,   /* 0.7 → 1(작가 2026-12-14 "랜딩 배경의 실 더 진하게") */ em: 0.015, pitch: 4.5, ply: 0.09,   /* em 0.028 → 0.015 · pitch 2.4 → 4.5(작가 2026-12-14 A안 "적용을 해봐"): 실 글자 1080p 30 → 16px, 올 간격은 72px 그대로 → 꺾임 반지름이 실 굵기보다 넉넉해 ROW처럼 매끈히 돎. 아래 글자 배 값들도 같은 px가 되게 맞춤 */ move: "down",   /* pitch 3.4 → 2.4(작가 2026-12-14 "실의 행간을 줄일거야") · move: 짜임 배치는 늘 아래로 */ layout: "tap", colW: 37, minW: 11, breakP: 0.5, stepP: 0.5, stepRun: 3.7, fillP: 0.8, fillGap: 0.56, bits: 0.5, bitMin: 3, bitMax: 14, hole: 1, glass: true, knock: 0.5,   /* glass = 로고·버튼 뒤 유리(작가 2026-12-15 "유리효과를 방명록에도 적용해보자", 영수증 웹과 같게) → 글자 외곽 비킴은 끔, false면 비킴으로 돌아감 */ feather: 0.35,   /* feather = 비킨 자리 가장자리가 흐려지는 폭(기본 글자 배, 1080p 약 5px, 0.7 → 0.35 작가 2026-12-14 "페더 범위를 줄여보자", 작가 2026-12-14 "윤곽을 딱떨어지게하지 말고, 페더값을 줘") */   /* knock = 로고·버튼 글자 외곽에서 띄우는 여백(기본 글자 배, 1080p 약 7px): 그 안에서만 가로실이 안 보임(작가 2026-12-14 영수증 웹 랜딩 "글자 외곽+ 여백 조금만" → "이거 방명록 웹에도 적용해보자") */   /* bits = 빈자리 토막을 남길 비율(0 = 없음, 1 = 빈틈 없이): 1 → 0(작가 2026-12-14 "짧은 선을 없애보자 그냥") → 0.5("아까 가득찬거랑 지금 버전의 중간") */   /* hole = 로고·버튼 둘레로 가로실을 가릴 폭(글자 배, 1080p 16px) */   /* bitMin~bitMax = 빈자리를 메우는 끊긴 실 토막 길이(글자 배, 1080p 48~224px) */   /* fillP = 반원이 옆 구역 빈자리로 늘어날 확률 · fillGap = 늘어난 반원과 다른 실 사이(글자 배) · breakP = 사람이 바뀌는 자리에서 실이 끊길 확률 · stepP = 반원 대신 계단으로 내려갈 확률 · stepRun = 계단 사이 최소 곧은 길이(글자 배) */   /* 짜임 배치(작가 2026-12-14 "패턴제작처럼 사선으로"): layout "tap" = 구역마다 부분 씨실, "row" = 식서~식서 한 올 · colW = 구역 폭 기준(글자 배) · minW = 구역 최소 폭(글자 배) */ steps: 8, rest: 0.8,   /* 쉼 2.5 → 1.5(작가 2026-12-14 "쉬는시간을 1.5초정도로") → 0.8초("0.8초정도로 더 줄여보자"), 한 주기 약 1.3초 · 1080p 평균 약 56px/초 */   /* 한 번 쉬는 사이에 꼭 올 하나(pitch)만큼 내려감: pitch/8씩 8번(1080p 9px) + 쉼 → 쉴 때 올이 늘 같은 높이라 로고 칸 가장자리에 걸치지 않음, 평균 약 24px/초 그대로(작가 2026-12-14 "실이 이동하는 단위와 크기가 안맞아서" · "내려가는 속도도 조절하고") */   /* 느리게(작가 2026-12-14 "실 이동이 너무 빨라. 속도만 늦추자"): 한 번 7.5px·쉼 1초 → 평균 약 24px/초(전 약 81) */ warpGap: 3.5, warpA: 0.6, fineGap: 0.93, fineA: 0.12 };   /* fineGap = 아주 흐린 세로실 간격(글자 배, 1080p 약 15px) · fineA = 그 불투명도 */   // 랜딩 실: em = 글자 크기(화면 높이 배, 1080p 30px) · pitch = 올 간격(글자 배) · ply = 가닥 굵기(글자 배) · steps·rest·pull = 당기는 박자(BEAT.hold마다 글자 pull배씩 steps번 당기고 rest초 쉼)   // weftA 0.3 → 0.45(작가 2026-12-14 "랜딩 그래픽 진하기를 조금만 더 올리고") · warpGap = 연한 세로실 간격(RX 배) · warpA = 연한 세로실 불투명도   // weftA = 실 불투명도(작가 2026-12-14 "배경의 실을 좀 투명도를 높이자") · rowSec = 한 올 간격만큼 흘러가는 시간(초)
// ---------- 랜딩 시험안(작가 2026-12-15 "지금 영수증 웹보다 임팩트가 적은거같긴한데" → Claude 안 A·B·C·D → "다 해보고 로컬로 띄워서 링크 줘봐") ----------
// 주소 끝 ?land=글자들 로 켬(없으면 지금 랜딩 그대로). 여러 개를 같이 켤 수 있음(?land=abcd)
//  a = 쌓임: 천이 화면 아래에서부터 남긴 글 수만큼 차오르고 위는 빈 세로실(천은 내려가지 않음)
//  b = 크기: 실 글자 2배(1080p 16 → 32px), 올 간격·구역 폭은 같은 비율로
//  c = 사건: 천 전체가 내려가는 대신 멈춰 있고, 한 사람의 실이 제 길을 따라 처음부터 끝까지 짜여 들어감(북 = 세로 막대), 끝나면 쉬고 다음 사람
//  d = 대비: 가닥을 굵게(글자 0.09 → 0.15배), 연한 세로실은 더 흐리게
// 기본 랜딩 = g(GRID 그림, 작가 2026-12-16 "http://localhost:8770/index.html?land=g&demo=days" → "이걸로"). 예전 기본(부분 씨실 천)은 ?land=0
const LAND = /[?&]land=/.test(location.search) ? ((location.search.match(/[?&]land=([a-dgmpstw]+)/) || [])[1] || "") : "g";
const LV = { a: LAND.includes("a"), b: LAND.includes("b"), c: LAND.includes("c"), d: LAND.includes("d"), m: LAND.includes("m") || LAND.includes("w"), w: LAND.includes("w"), p: LAND.includes("p") || LAND.includes("t") || LAND.includes("s"), t: LAND.includes("t"), s: LAND.includes("s"), g: LAND.includes("g") };
//  m = 산(작가 2026-12-15 "처음엔 빈화면이다가, 실이 아래에서 차오르면서 패턴을 이루게 해보자. 한층한층 쌓는 방식 말고, 산모양으로"):
//      랜딩이 뜰 때마다 빈 세로실에서 시작. 한 사람 = 산 하나 = 실 한 가닥이 아래 올부터 좌우로 오가며 위로 올라가고, 오갈 때마다 양 끝이 안으로 들어와 산 모양
//      (태피스트리에서 언덕을 먼저 짜고 골짜기를 나중에 메우는 방식). 산은 아무 평평한 자리(낮은 곳일수록 자주)에 얹혀 산 위에 산이 서기도 하고,
//      골짜기는 뒤에 오는 산이 메움 → 화면 위까지 차면 그대로 멈춤. 글이 길수록 산이 큼. 오래된 글부터 짬
const LAND_M = { sec: 30, overlap: 0.35, stMin: 1, stMax: 4, k: 4, lenMin: 150, lenMax: 500, minSpan: 3, valley: 1.5, pitch: 3.6 };   // sec = 다 차기까지(초) · overlap = 앞 산이 이만큼 짜이면 다음 산 출발 · st = 한 번 오갈 때 끝이 들어오는 폭(글자 배) · 실 길이 = 글 실 길이 × k(글자 lenMin~lenMax배) · valley = 낮은 자리를 고르는 정도(Claude 값)
if (LV.b) { const k = 0.5; Object.assign(COVER, { em: 0.03, pitch: 3.2, colW: COVER.colW * k, minW: COVER.minW * k, stepRun: COVER.stepRun * k, fillGap: COVER.fillGap * k, bitMin: COVER.bitMin * k, bitMax: COVER.bitMax * k, fineGap: COVER.fineGap * k }); }
if (LV.d) Object.assign(COVER, { ply: 0.15, warpA: 0.3, fineA: 0.05 });
if (LV.m || LV.p) COVER.pitch = LAND_M.pitch;
//  w = 시간의 결(2026-12-16 작가: 단조롭다·컨셉이 별로 → 방향 '시간의 결' — 천의 밀도가 실제 기록을 따름):
//      실 한 가닥이 오래된 글부터 식서~식서를 오가며 아래에서 위로 짜임(한 사람 = 한 올, 그 사람 색). 올 사이 = 앞 사람과 남긴 시각 차이:
//      붐빈 때는 올이 겹쳐 촘촘·진하게, 뜸한 때는 성기게(꺾임 고리가 커짐), gapMin분 넘게 빈 때는 실을 끊고 날실만(brk).
//      (같은 날 작가 "아무도 안왔을때는 밀도고 뭐고 아무것도 없게돼. 그러면 안돼") → 바탕 실 = 시간: 사람과 상관없이 고른 간격으로 늘 짜여 있고, 방문객 실이 남긴 시각 자리에 그 위로 들어감.
//      랜딩이 뜰 때마다 sec초 동안 처음부터 짜이고(박자마다), 다 짜이면 그대로 둠. a = 실 불투명도(겹친 만큼 진해짐) (Claude 값)
const LAND_W = { sec: 24, hours: 8, pitch: 2.6, gapMin: 60, minPass: 1.5, text: "거듭나", color: "#263a80", tone: [0.18, 0.62], a: 0.85 };   // hours = 보여 주는 시간 · pitch = 바탕 실 간격(글자 배) · minPass = 방문객 한 올이 짜이는 최소 시간(분) · text·color·tone = 바탕 실 글자·색(HSL 채도·명도)
if (LV.w) COVER.weftA = LAND_W.a;
//  p = 무늬(작가 2026-12-15 "작은 패턴들이 쌓여서, 그게 또 패턴을 만들면 좋겠는데. 랜덤으로 하지 말고, 이후에 화면 끝까지 쌓였으면 아래로 내려가서 비워지게. 방명록입력했을때처럼. 실 크기를 작은채로 유지하고"):
//      한 사람 = 작은 산(Δ, 위로 좁아짐) 또는 그 사이 골짜기(∇, 위로 넓어짐) 하나. 한 층(band올)은 Δ∇가 번갈아 빈틈없이 맞물리고,
//      위 층은 반 칸 엇갈려 Δ 위에 ∇, ∇ 위에 Δ → 비탈선이 층마다 꺾여 큰 마름모 격자가 됨(작은 무늬가 쌓여 큰 무늬). 무작위 없음.
//      짜는 순서 = 가운데부터 바깥으로, 아래 층부터(아래 실이 다 짜인 뒤에 위) → 전체가 큰 산 모양으로 차오름.
//      화면 끝까지 차면 hold초 멈춘 뒤 방명록 완료 때처럼 박자마다 글자 한 칸씩 아래로 내려가 비워지고, 다음 사람들로 다시 짬
//  p = Geodeup 모듈(같은 날 작가: "geodeup모듈" — 큰 무늬를 Geodeup 모듈로): 실 가닥 하나하나가 Geodeup 모듈 무늬이고, 그 실이 쌓여 큰 Geodeup 모듈 글자가 됨(작은 Geodeup이 쌓여 큰 Geodeup).
//      남긴 글의 글자들을 오래된 글부터 차례로, 글자 하나 = 6올 × 모듈 칸(모듈 한 칸 = 올 하나 높이). 한 글자를 그 사람 실 한 가닥이 아래 모듈 줄부터 좌우로 오가며 짜고,
//      모듈이 찬 칸에서만 실이 보임(빈 칸은 세로실 뒤로 지나감), 글자 양옆에서 반원으로 꺾임. 순서·멈춤·내려감은 아래 t와 같음
//  t = 마름모(Δ∇): p의 모양만 다름(작은 산·골짜기가 엇갈려 쌓여 큰 마름모 격자)
const LAND_G = { line: 1, gapMin: 1 };
//  s = BI 실 띠(같은 날 작가: 그래픽팀 실 그래픽(글자 줄 + 거울상이 가운데 축에서 맞붙은 세로 띠)을 보여 주며 "이런 형태의 일부가 만들어지게 해봐"):
//      화면 가운데 세로 축. 글자를 90° 돌려 윗변이 축을 향하게 왼쪽에, 오른쪽엔 그 거울상. 글자는 남긴 글(오래된 글부터)이 위→아래로 이어짐.
//      가로 올 하나가 띠 양쪽 절반을 함께 지나가며 모듈이 찬 칸에서만 보임 → 좌우 대칭. 모듈 한 칸 = 올 rows개(정사각). 아래에서 차오르고 다 차면 내려가 비워짐(p와 같음)
const LAND_S = { rows: 3, axis: 0.25, gap: 1, pitch: 2.3, hi: [0.9, 0.5], lo: [0.15, 0.32], sq: 0.6 };   // rows = 모듈 한 칸의 올 수 · axis = 두 절반 사이(모듈 배) · gap = 글자 사이(모듈 배) · pitch = 올 간격(글자 배, 1080p 37px)
//   작가(같은 날): "공중에 띄우는 방식이 아니라, 나머지 실들도 채워야하고, 패턴부분만 명도와 채도를 높게" → 올은 화면 식서~식서를 다 지나가고(꺾임 포함, 글자 사이 올도 짬),
//   모듈이 찬 칸 = hi [채도, 명도](그 사람 색상 그대로), 나머지 = lo [채도, 명도]. HSL 값 (Claude 값)
if (LV.s) COVER.pitch = LAND_S.pitch;
const LAND_P = { band: 4, st: 1.2, span: 3, sec: 30, overlap: 0.3, slope: 1.5, hold: 3 };   // band = 한 층 올 수 · st = 한 올마다 비탈이 옮겨 가는 폭(글자 배) · span = 가장 좁은 자리 실 길이(글자 배) · slope = 큰 산 비탈(가운데에서 멀수록 늦게, 층 높이 몇 배) (Claude 값)   // m: 올을 바짝(글자 4.5 → 3.6배, 1080p 72 → 58px) → 산이 천처럼 촘촘
const LAND_A = { n0: 100, top: 1 };   // a: 차오르는 높이 = 화면 올 수 × (1 − e^(−글 수/n0)), 맨 위 top올은 늘 비움(Claude 값)
const LAND_C = { step: 1.5, rest: 2.5 };   // c: 박자(BEAT.hold)마다 글자 step배씩 짜이고, 다 짜이면 rest초 쉼(Claude 값)
const cover = { el: $("cover"), cv: $("cvCloth"), on: COVER.use, tw: null };
// 랜딩(작가 2026-12-14 "초반에 랜딩으로 아까 쌓인 실이 표현되게 하자"): 기본으로 켬. 주소 끝에 ?nocover를 붙이면 표지 없는 판
if (!COVER.use) cover.el.classList.remove("on");
const cssVar = (k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
// 랜딩 실 그래픽(작가 2026-12-14 "실 그래픽 자체의 크기를 키우자 … 실 그래픽 자체는 너가 따로 만들어봐"):
// Geodeup2는 글자 칸이 가로줄 6단(모듈 줄)으로 짜인 서체 → 글자를 그리지 않고, 6단마다 '모듈이 지나가는 구간'만 가는 실(올) 한 가닥으로 뽑음.
// 글자 + 위아래 반전본(BI ② 실 한 단위) = 올 12가닥이 나란한 한 묶음의 실. 가로 막대(씨실 모듈)는 길게, 세로 막대·점은 짧게 끊긴 올이 되어
// 그 사람이 쓴 글이 실의 결(끊김 무늬)로 남음. 식서에서 꺾일 때 12가닥이 동심 반원으로 함께 돌아 아래 올과 이어짐(안쪽 가닥은 작게, 바깥 가닥은 크게 돎)
const PLY_ROWS = [-0.325, -0.16, 0, 0.17, 0.345, 0.51];   // 모듈 줄 가운데(기준선 기준 em, Chrome 실측: 글자 40자 잉크 줄 분포)
function coverGeo() {
  const vw = innerWidth, vh = innerHeight, g = Math.round(vh * COVER.em), pitch = Math.round(g * COVER.pitch);
  const ext = (ASC + PLY_ROWS[PLY_ROWS.length - 1]) * g + g * 0.1;   // 실 반폭(축 ~ 바깥 가닥)
  // 양옆 흰 여백(화면 끝 ~ 꺾인 실 바깥 끝) = 전(ROW 여백 기준)의 절반(작가 2026-12-14 "양옆 아예 흰 여백을 줄여. 지금의 절반정도로")
  const gap = Math.max(LV.b ? Math.round(g * 0.3) : -1e9, Math.round(((2 * FT + MG) / 2 + MG + RX * 0.45 - ext) / 2));
  const xL = gap + ext + pitch / 2, M = xL - pitch / 2;   // 식서 선 = 꺾임 반원의 가운데 반지름 자리(ROW처럼 꺾인 실이 식서 위를 지나감)
  const xR = vw - xL, rm = pitch / 2, Lrow = xR - xL, span = Math.PI * rm;
  const rows = Math.ceil(vh / pitch) + 2, y0 = Math.round(vh / 2 - ((rows - 1) * pitch) / 2);   // 화면 위·아래 밖까지 올을 깔아 길이 화면 밖에서 들어오고 나감
  return { g, pitch, rm, xL, xR, sL: M, sR: vw - M, Lrow, span, L: Lrow + span, rows, y0, cap: Math.max(1, Math.floor(vh / pitch)) };
}
// 글자 하나의 올 무늬: 6단마다 [시작, 끝](em) 구간들. 큰 글자로 한 번 그려 모듈 줄 가운데(±0.03em 세 줄)를 훑어 잼
const plyOf = (() => {
  const E = 120, c = document.createElement("canvas"), m = new Map();
  c.width = E * 1.6; c.height = E * 2;
  const x = c.getContext("2d", { willReadFrequently: true });
  return (ch) => {
    if (m.has(ch)) return m.get(ch);
    const base = E, a = adv(ch, E);
    x.clearRect(0, 0, c.width, c.height); x.font = `${E}px "Geodeup2"`; x.fillStyle = "#000"; x.fillText(ch, 0, base);
    const W = Math.ceil(a), rows = PLY_ROWS.map((cy) => {
      const ys = [-0.03, 0, 0.03].map((dy) => Math.round(base + (cy + dy) * E)), runs = [];
      const d = ys.map((y) => x.getImageData(0, y, W, 1).data);
      let st = -1;
      for (let X = 0; X <= W; X++) {
        const on = X < W && d.some((r) => r[X * 4 + 3] > 128);
        if (on && st < 0) st = X;
        if (!on && st >= 0) { runs.push([st / E, X / E]); st = -1; }
      }
      return runs;
    });
    const out = { a: a / E, rows };
    m.set(ch, out);
    return out;
  };
})();
const selvImg = new Image();
selvImg.onload = () => { if (cover.on) buildCover(); };
selvImg.src = "assets/thread/warp05c.svg";
const warpLight = new Image();
warpLight.onload = () => { if (cover.on) buildCover(); };
warpLight.src = "assets/thread/warp05.svg";
// 실을 뽑듯이(작가 2026-12-14 "그냥 단순히 위에서 아래로 흐르는게 아닌, 선을 뽑듯이, 선 하나하나가 정해진 경로로 이동하게"):
// 길(경로)은 제자리 — 맨 위 올 왼→오, 오른쪽 식서에서 반원으로 꺾여 아래 올 오→왼, … 지그재그로 화면 아래까지 한 가닥.
// 실 무늬(가닥 12개)가 그 길을 따라 끌려감: 새 글이 맨 위에서 들어와 올을 지나고 꺾임을 돌아 아래 올로, 화면 아래로 빠져나감. 글은 entries를 끝없이 되풀이.
// 한 사람 몫 = 올 하나 + 꺾임 하나 길이(그 사람 실을 되풀이해 채움). 오→왼 올에서는 실이 반원을 돌아 뒤집힌 모양(좌우 반전, 가닥은 위아래 대칭이라 그대로)
const toneHex = (hex, sl) => {                           // 그 색의 색상(hue)은 두고 채도·명도만 바꿈 (s: BI 실 띠)
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, gg = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
  let h = 0; if (mx > mn) { const dd = mx - mn; h = mx === r ? ((gg - b) / dd) % 6 : mx === gg ? (b - r) / dd + 2 : (r - gg) / dd + 4; h *= 60; if (h < 0) h += 360; }
  return `hsl(${h.toFixed(1)} ${sl[0] * 100}% ${sl[1] * 100}%)`;
};
function ribbonOf(p, tone) {                                     // 사람 p의 실 한 몫: 길을 따라가는 방향(x)으로 그린 띠 + 글자 자리
  const F = cover.flow, N = F.seq.length, kk = ((p % N) + N) % N;
  const key = tone ? kk + tone : kk;
  let rb = F.cache.get(key);
  if (rb) return rb;
  const { g, L } = F.geo, d = F.d, i = F.seq[kk], th = threadOf(i), offs = F.offs, ext = F.ext, t = F.t;
  const glyphs = [];
  for (let x = 0, n = 0; x < L; n++) { const P = plyOf(th.cs[n % th.cs.length]); glyphs.push({ x, P }); x += P.a * g; }
  const cv = document.createElement("canvas"); cv.width = Math.ceil(L * d); cv.height = Math.ceil(ext * 2 * d);
  const c = cv.getContext("2d");
  const col = tone ? toneHex(colorOf(i), LAND_S[tone]) : colorOf(i);
  c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = col;
  for (const { x, P } of glyphs) P.rows.forEach((runs, j) => { for (const [u0, u1] of runs) for (const sg of [1, -1]) c.fillRect(x + u0 * g, ext + sg * offs[j] - t / 2, (u1 - u0) * g, t); });
  rb = { cv, glyphs, color: col };
  if (F.cache.size > 64) F.cache.clear();
  F.cache.set(key, rb);
  return rb;
}
// ---------- 짜임 배치 (작가 2026-12-14 "실이 지금은 끝에서 끝까지 있는데, 그러지 말고, 패턴제작처럼 사선으로 짜이기도 하고, 그렇게 해보자") ----------
// 태피스트리의 부분 씨실: 천을 세로 구역 몇 개로 나누고, 실은 제 구역 안에서만 오감. 구역 경계는 사선(톱니·비탈)·곧은 선 중 하나라
// 경계가 두 올마다 한 칸씩 옮겨 가며 사선 무늬가 생김. 경계에서 양쪽 실이 번갈아(위 구역은 짝수 사이, 옆 구역은 홀수 사이) 꺾여 지퍼처럼 맞물림.
// 꺾임은 바깥 식서·구역 경계 모두 12가닥 반원. 경계에서는 양쪽 구역의 반원이 번갈아 들어가 틈을 메움(세로실에 빈틈 없음).
// 한 사람 = 한 구역의 2~4올(제 구역 안에서 오감, 구역 안 실은 끊김 없이 이어지며 사람마다 색이 바뀜). 천 전체가 위에서 아래로 내려감(작가 2026-12-14 "실이 지금처럼 흐르는게 아니라, 그냥 위에서 아래로 천천히 이동").
// 배치는 고정, 올 묶음마다 사람은 처음 필요할 때 정해 기억(tapWho) → 새 글은 아직 안 보인 맨 아래 묶음부터 = 위에서 들어와 천과 함께 내려감(작가 2026-12-16)
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function tapLayout(geo, ext, seed) {
  const { g, rm, xL, xR } = geo, R = mulberry(seed);
  const W = xR - xL, K = Math.max(2, Math.min(5, Math.round(W / (g * COVER.colW)))), minW = g * COVER.minW;
  // 반 틈: 양쪽 구역의 12가닥 반원(바깥 가닥 반지름 rm + ext)이 번갈아 들어가되 서로 안 겹치는 만큼(작가 2026-12-14 "지금 실끼리 겹쳐. 그거 간격 띄워").
  // 두 반원은 한 올 간격(pitch)만큼 위아래로 어긋나 있어, 가운데 높이에서 각자 √((rm+ext)² − (pitch/2)²)씩 틈으로 들어옴 → 그 합 + 여유
  const gh = Math.sqrt(Math.max(0, (rm + ext) ** 2 - (geo.pitch / 2) ** 2)) + g * 0.1;
  const lane = Math.max(0, (W / K - minW) / 2 - gh);        // 경계가 움직일 수 있는 폭(구역이 minW보다 좁아지지 않게)
  const tri = (v) => 2 * Math.abs(((v % 2) + 2) % 2 - 1) - 1;
  const bounds = [() => xL];
  for (let j = 1; j < K; j++) {
    const base = xL + (W * j) / K, t = R(), ph = R() * 40;
    if (t < 0.45) { const A = lane * (0.75 + 0.25 * R()), P = 3 + Math.floor(R() * 5); bounds.push((q) => base + A * tri((q + ph) / P)); }      // 잦은 톱니
    else if (t < 0.85) { const A = lane, P = 8 + Math.floor(R() * 9); bounds.push((q) => base + A * tri((q + ph) / P)); }                       // 긴 사선(완만한 톱니)
    else bounds.push(() => base);                                                                                                               // 곧은 틈
  }
  bounds.push(() => xR);
  const cols = [];
  for (let c = 0; c < K; c++) cols.push({ len: 2 + Math.floor(R() * 3), ph: Math.floor(R() * 4), off: c * 7 + Math.floor(R() * 5) });
  return { K, bounds, gh, cols, seed };
}
// 위치 (c, q)마다 늘 같은 난수(배치가 내려가도 무늬가 안 바뀜)
const tapRand = (s, a, b) => mulberry((s ^ Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) | 0)();
// 랜딩 로고·버튼 자리: 가로실(씨실)만 안 보이게 가림(작가 2026-12-14 "로고 자리올때는 가로실만 안보이고, 배경의 세로실은 보이게 가능한가? 실 자체를 없애지 말고").
// 실 길·꺾임은 그대로, 그리는 것만 이 사각형들 밖으로 → 세로실(먼저 그림)은 그대로 보임. 로고·버튼 따로(둘레 COVER.hole 글자 배). 표지가 보일 때 한 번 잼
function coverHole(F) {
  if (F.hole !== undefined) return F.hole;
  const m = cover.el && cover.el.querySelector(".cvMark"), lg = m && m.querySelector(".logo"), bt = m && m.querySelector("button");
  if (!lg || !bt) return null;
  const o = F.cv.getBoundingClientRect(), p = F.geo.g * COVER.hole, rs2 = [lg.getBoundingClientRect(), bt.getBoundingClientRect()];
  if (!rs2[0].width || !rs2[1].width) return null;   // 아직 안 보임 → 다음 장면에 다시 잼
  const Y = F.holeY, yy = Y ? [[Y.t, Y.m], [Y.m, Y.b]] : rs2.map((a) => [a.top - o.top - p, a.bottom - o.top + p]);   // 위아래는 올 사이 가운데에 맞춘 칸(buildCover)
  F.hole = rs2.map((a, i) => ({ l: a.left - o.left - p, r: a.right - o.left + p, t: yy[i][0], b: yy[i][1] }));
  return F.hole;
}
// 올 묶음(구역 c, 사람 칸 q) → 사람. 한 번 정하면 그대로(글이 늘어도 이미 짜인 천은 안 바뀜).
// 새로 정할 묶음은 아래(먼저 화면에 들어오는 것)부터: 새 글(fresh)이 있으면 그것부터, 없으면 남긴 글을 오래된 것부터 차례로 돌아가며.
// 새 글이 생기면(buildCover) 아직 화면에 안 들어온 묶음은 다시 정함 → 새 글이 바로 다음에 위에서 들어옴(작가 2026-12-16 "새로 남기면, 그 글이 추가되면서 천이 아래로 흐르게")
const tapState = { map: new Map(), ptr: 0, fresh: [], purge: false, key: "" };
function tapWho(F, lo, hi, kTop) {
  const S = tapState, T = F.cols, N = F.seq.length, key = [F.vw, F.vh, F.d, F.geo.pitch].join("|");
  if (S.key !== key) { S.map.clear(); S.key = key; }
  const pos = F.pos || (F.pos = new Map(F.seq.map((i, k) => [i, k])));
  if (S.purge) { for (const [k, v] of S.map) if (v.r1 < kTop) S.map.delete(k); S.purge = false; }   // 아직 안 보인 묶음만 다시
  const need = [];
  for (let c = 0; c < T.K; c++) {
    const col = T.cols[c], n = col.len, q0 = Math.floor((lo + col.ph) / n) - 1, q1 = Math.floor((hi + col.ph) / n) + 1;
    for (let q = q0; q <= q1; q++) { const v = S.map.get(c + "|" + q); if (!v || !pos.has(v.i)) need.push({ c, q, r0: q * n - col.ph, r1: q * n - col.ph + n - 1 }); }
  }
  need.sort((a, b) => b.r0 - a.r0 || a.c - b.c);
  for (const g of need) {
    let k;
    while (S.fresh.length && !pos.has(S.fresh[0])) S.fresh.shift();
    if (S.fresh.length) k = pos.get(S.fresh.shift()); else k = ((S.ptr++ % N) + N) % N;
    S.map.set(g.c + "|" + g.q, { i: F.seq[k], r0: g.r0, r1: g.r1 });
  }
  if (S.map.size > 3000) for (const [k, v] of S.map) if (v.r0 > hi + 40) S.map.delete(k);   // 화면 아래로 멀리 지나간 것
  return (c, q) => { const v = S.map.get(c + "|" + q); return v && pos.has(v.i) ? pos.get(v.i) : 0; };
}
function drawCoverTap() {
  const F = cover.flow, { cv, d, vh, geo } = F, ctx = cv.getContext("2d"), T = F.cols;
  const { g, pitch, rm, y0, L } = geo, ext = F.ext, t = F.t, V = F.y, H = Math.PI / 2;
  const k0 = Math.floor((-ext - pitch - y0 - V) / pitch) - 1, k1 = Math.ceil((vh + ext - y0 - V) / pitch) + 1;
  // 사람 띠 rb의 [o, o+len) 구간을 fn(o', s', len')로 — 띠 길이 L을 넘으면 처음부터 되풀이
  const runs = (o, len, fn) => { let a = ((o % L) + L) % L, done = 0; while (done < len - 1e-6) { const w = Math.min(len - done, L - a); fn(a, done, w); done += w; a = 0; } };
  const even = (r) => ((r % 2) + 2) % 2 === 0;
  const straight = (rb, s0, xs, dir, len, y) => {   // 곧은 실 [s0, s0+len)을 xs부터 dir 쪽으로
    if (len <= 0 || y + ext <= 0 || y - ext >= vh) return;
    runs(s0, len, (o, dn, w) => {
      ctx.setTransform(dir * d, 0, 0, d, (xs + dir * dn) * d, (y - ext) * d);
      ctx.drawImage(rb.cv, o * d, 0, Math.min(w * d, rb.cv.width - o * d), rb.cv.height, 0, 0, w, ext * 2);
    });
  };
  // 꺾임 한 가닥: kind "u" = 반원으로 돌아 반대로(식서·구역 경계), "s" = 4분원 둘로 한 올 내려가 같은 쪽으로 계속(계단)
  // f = 꺾임 가운데 선을 따라 잰 각(0 ~ π). "s"의 앞 4분원은 "u"와 같고, 뒤 4분원은 다음 올 쪽 중심(e ± 2rm)을 바깥에서 돎 → 가닥 순서가 이어짐
  const arcPly = (kind, e, cy, dir, f0, f1, off) => {
    const a1 = kind === "u" ? f1 : Math.min(f1, H), rA = rm - off;
    if (a1 > f0 && rA > t) { ctx.beginPath(); if (dir > 0) ctx.arc(e, cy, rA, -H + f0, -H + a1, false); else ctx.arc(e, cy, rA, -H - f0, -H - a1, true); ctx.stroke(); }
    if (kind === "s" && f1 > H) {
      const p0 = Math.max(0, f0 - H), p1 = f1 - H, rB = rm + off, cx2 = e + dir * 2 * rm;
      ctx.beginPath(); if (dir > 0) ctx.arc(cx2, cy, rB, Math.PI - p0, Math.PI - p1, true); else ctx.arc(cx2, cy, rB, p0, p1, false); ctx.stroke();
    }
  };
  const turn = (rb, s0, kind, e, y, dir, len = Math.PI * rm) => {
    const cy = y + rm;
    if (len <= 0 || cy - rm - ext >= vh || cy + rm + ext <= 0) return;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.strokeStyle = rb.color;
    runs(s0, len, (o, dn, w) => {
      const xr0 = o, xr1 = o + w;
      for (const { x, P } of rb.glyphs) {
        if (x > xr1 || x + P.a * g < xr0) continue;
        P.rows.forEach((rr6, j) => {
          for (const [v0, v1] of rr6) {
            const a0 = Math.max(xr0, x + v0 * g), a1 = Math.min(xr1, x + v1 * g);
            if (a1 <= a0) continue;
            const f0 = (dn + a0 - xr0) / rm, f1 = (dn + a1 - xr0) / rm;
            for (const sg of [1, -1]) arcPly(kind, e, cy, dir, f0, f1, sg * F.offs[j]);
          }
        });
      }
    });
  };
  ctx.globalAlpha = COVER.weftA; ctx.lineCap = "butt"; ctx.lineWidth = t;
  const m = g * COVER.stepRun, S2 = 2 * rm, R = rm + ext;
  // 1) 구역마다 실 길을 정함(화면 위아래로 몇 올 더). 같은 구역의 한 올에는 실 하나 → byR[c].get(r) = 그 올
  const lo = k0 - 6, hi = k1 + 6, paths = [], who = tapWho(F, lo, hi, k0);
  for (let c = 0; c < T.K; c++) {
    const col = T.cols[c], n = col.len, threads = [], byR = new Map();
    // 경계가 사선으로 움직이면 위아래 이웃 꺾임끼리 틈이 그만큼 좁아짐 → 이웃 꺾임 자리(±1올)까지 보고 가장 안쪽에 맞춤(작가 2026-12-14 "아직 겹치는 부분이 있어. 중심부 꺾이는 부분")
    const bL = (h) => Math.max(T.bounds[c](h - 1), T.bounds[c](h), T.bounds[c](h + 1)), bR = (h) => Math.min(T.bounds[c + 1](h - 1), T.bounds[c + 1](h), T.bounds[c + 1](h + 1));
    // 올 r이 쓸 수 있는 폭. 오른쪽 반원은 (짝, 홀) 올 사이, 왼쪽 반원은 (홀, 짝) 올 사이에서만 → 이웃 구역 반원과 번갈아 맞물림
    const rowX = (r) => { const ev = even(r), lp = ev ? r - 0.5 : r + 0.5, rp = ev ? r + 0.5 : r - 0.5; return [c === 0 ? geo.xL : bL(lp) + T.gh, c === T.K - 1 ? geo.xR : bR(rp) - T.gh]; };
    const q0 = Math.floor((lo + col.ph) / n) - 1, q1 = Math.floor((hi + col.ph) / n) + 1;
    for (let q = q0; q <= q1; q++) {
      const r0 = q * n - col.ph, r1 = r0 + n - 1, rb = ribbonOf(who(c, q)), rows = [];   // 한 사람 = 그 구역의 n올(위로 갈수록 다음 사람)
      // 사람이 바뀌는 자리: 절반쯤(COVER.breakP)은 실이 끊김(작가 2026-12-14 "지금은 실들이 너무 위에서 아래까지 다 이어져있어. 중간에 끊기는 것들도 있어야해")
      const brkEnd = tapRand(T.seed, c * 1009 + 3, q) < COVER.breakP, brkStart = tapRand(T.seed, c * 1009 + 3, q - 1) < COVER.breakP;
      const cut0 = brkStart ? 0.15 + 0.6 * tapRand(T.seed, c * 1009 + 1, q) : 0, cut1 = brkEnd ? 0.15 + 0.6 * tapRand(T.seed, c * 1009 + 2, q) : 0;
      // 계단(작가 2026-12-14 "왼쪽으로 실이 이동하다가 아래로 꺾여서 다시 왼쪽으로도 가게"): 같은 쪽으로 가며 한 올 내려가는 꺾임.
      // 반원은 올 짝수·홀수에 맞는 쪽에서만 돌 수 있어서(이웃 구역과 맞물림), 계단 하나를 내려가면 다음 올은 반원을 못 돌고 한 번 더 계단 → 계단은 두 번씩(사선)
      let dir = even(r0) ? 1 : -1, xs = null, pend = null;
      for (let r = r0; r <= r1; r++) {
        const [X0, X1] = rowX(r), edge = dir > 0 ? X1 : X0;
        if (xs === null) { const st = dir > 0 ? X0 : X1; xs = st + (edge - st) * cut0; }
        const agree = (dir > 0) === even(r), E = (rr) => { const [a, b] = rowX(rr); return dir * ((dir > 0 ? b : a) - xs); };
        let xe, kind = null;
        if (!agree && pend !== null) { xe = pend; kind = "s"; pend = null; }
        else if (r === r1 && brkEnd) xe = xs + (edge - xs) * (1 - cut1);
        else if (!agree) xe = xs + (edge - xs) * 0.5;   // (계획이 어긋난 경우) 실이 여기서 끝남
        else {
          xe = edge; kind = r < r1 || !brkEnd ? "u" : null;
          const canS = r < r1 && !(r === r1 - 1 && !brkEnd);
          if (canS && tapRand(T.seed, c * 1009 + 5, r) < COVER.stepP) {
            const need2 = r + 1 < r1;   // 다음 올도 계단으로 내려가야 하는지(마지막 올이 끊기는 자리면 한 번만)
            const u1max = need2 ? Math.min(E(r) - S2, E(r + 1) - 2 * S2 - m, E(r + 2) - 2 * S2 - 2 * m) : Math.min(E(r) - S2, E(r + 1) - S2 - m);
            if (u1max >= m) {
              const u1 = m + (u1max - m) * tapRand(T.seed, c * 1009 + 6, r);
              xe = xs + dir * u1; kind = "s";
              if (need2) { const lo2 = u1 + S2 + m, hi2 = Math.min(E(r + 1) - S2, E(r + 2) - S2 - m); pend = xs + dir * (lo2 + Math.max(0, hi2 - lo2) * tapRand(T.seed, c * 1009 + 7, r)); }
            }
          }
        }
        const row = { r, dir, xs, xe, kind, cs: r === r0 && brkStart }; rows.push(row); byR.set(r, row);
        if (!kind) break;
        if (kind === "u") { dir = -dir; const [a, b] = rowX(r + 1); xs = dir > 0 ? a : b; }
        else xs = xe + dir * S2;
      }
      threads.push({ rb, rows, c, q });
    }
    paths.push({ threads, byR });
  }
  // 2) 옆 구역 빈자리 메우기(작가 2026-12-14 "지금은 너무 3분할을 해서 해당 구역에만 있는 느낌인데, … 옆의 실이 메꿀수도 있게 해봐"):
  //    늘어날 수 있는 것 = 반원(그 두 올에서 그쪽이 비면 반원을 옮겨 두 올을 늘림) · 끊긴 실 끝(그 올에서 그쪽이 비면 곧게 늘림) · 끊긴 실 시작(뒤로 늘림).
  //    빈자리 끝(다른 실과 COVER.fillGap 띄움)까지, COVER.fillP 확률. 다른 실 자리는 1)에서 정한 대로만 봄 → 화면이 내려가도 같은 결과.
  //    서로 마주 보며 늘어날 수 있는 둘은 둘 사이 가운데를 넘지 않음(둘 다 늘어도 안 겹침)
  const occ = new Map(), mov = [], put = (r, it) => { if (!occ.has(r)) occ.set(r, []); occ.get(r).push(it); };
  paths.forEach(({ byR }, c) => {
    for (const [r, w] of byR) {
      if (w.xe !== w.xs) put(r, { c, lo: Math.min(w.xs, w.xe), hi: Math.max(w.xs, w.xe) });
      if (w.kind === "u") { const it = { c, lo: Math.min(w.xe, w.xe + w.dir * R), hi: Math.max(w.xe, w.xe + w.dir * R), md: w.dir, out: w.xe + w.dir * R, w, t: "u", rows: [r, r + 1] }; put(r, it); put(r + 1, it); mov.push(it); }
      if (w.kind === "s") { const it = { c, lo: Math.min(w.xe, w.xe + w.dir * S2), hi: Math.max(w.xe, w.xe + w.dir * S2) }; put(r, it); put(r + 1, it); }
      if (!w.kind) { const it = { c, lo: w.xe, hi: w.xe, md: w.dir, out: w.xe, w, t: "e", rows: [r] }; put(r, it); mov.push(it); }
      if (w.cs) { const it = { c, lo: w.xs, hi: w.xs, md: -w.dir, out: w.xs, w, t: "b", rows: [r] }; put(r, it); mov.push(it); }
    }
  });
  const gap = g * COVER.fillGap, moves = [];
  for (const it of mov) {
    const { c, md, out, rows, t: ty, w } = it;
    if (rows[0] < lo + 2 || rows[rows.length - 1] > hi - 2) continue;
    let lim = md > 0 ? geo.xR + (ty === "u" ? R : 0) : geo.xL - (ty === "u" ? R : 0);   // 바깥 반원 자리까지
    for (const r of rows) for (const o of occ.get(r) || []) {
      if (o.c === c || (md > 0) !== (o.c > c)) continue;
      if (md > 0) { lim = Math.min(lim, o.lo - gap); if (o.md === -1) lim = Math.min(lim, (out + o.out) / 2 - gap / 2); }
      else { lim = Math.max(lim, o.hi + gap); if (o.md === 1) lim = Math.max(lim, (out + o.out) / 2 + gap / 2); }
    }
    if (md * (lim - out) > g && tapRand(T.seed, c * 1009 + (ty === "u" ? 8 : ty === "e" ? 9 : 10), w.r) < COVER.fillP) moves.push([it, lim]);
  }
  for (const [{ c, t: ty, w, md }, x] of moves) {
    if (ty === "u") { w.xe = x - md * R; const nx = paths[c].byR.get(w.r + 1); if (nx) nx.xs = w.xe; }
    else if (ty === "e") w.xe = x;
    else w.xs = x;
  }
  // 3) 남은 빈자리는 끊긴 실 토막으로 메움(작가 2026-12-14 "이렇게 되면, 아예 빈틈이 없어야해. 중간중간에 끊기는 선으로라도 틈을 매꿔"):
  //    다 놓은 뒤 올마다 실이 없는 구간(다른 실과 fillGap 띄움)을 찾아, 길이 COVER.bitMin~bitMax(글자 배)의 토막을 같은 틈을 두고 채움. 토막 색·무늬는 자리마다 정해진 사람
  const bits = [];
  const whoAt = (r, x) => {                                  // 빈자리 토막 색 = 그 자리 구역·사람 칸의 사람(새 글이 화면 곳곳에 흩어져 나오지 않게)
    let c = 0; while (c < T.K - 1 && x >= T.bounds[c + 1](r)) c++;
    const col = T.cols[c]; return who(c, Math.floor((r + col.ph) / col.len));
  };
  if (COVER.bits > 0) {
  for (let r = Math.max(k0, F.fell ?? -1e9); r <= k1; r++) {
    const used = [];
    paths.forEach(({ byR }) => {
      const a = byR.get(r), b = byR.get(r - 1);
      if (a) {
        if (a.xe !== a.xs) used.push([Math.min(a.xs, a.xe), Math.max(a.xs, a.xe)]);
        if (a.kind === "u") used.push(a.dir > 0 ? [a.xe, a.xe + R] : [a.xe - R, a.xe]);
        if (a.kind === "s") { const p = a.xe + a.dir * R; used.push([Math.min(a.xe, p), Math.max(a.xe, p)]); }   // 계단 앞 4분원이 이 올에서 차지하는 만큼
      }
      if (b && b.kind === "u") used.push(b.dir > 0 ? [b.xe, b.xe + R] : [b.xe - R, b.xe]);
      if (b && b.kind === "s") { const p = b.xe + b.dir * (rm - ext), q2 = b.xe + b.dir * S2; used.push([Math.min(p, q2), Math.max(p, q2)]); }   // 계단 뒤 4분원
    });
    used.sort((u, v) => u[0] - v[0]);
    let x = geo.xL, i = 0;
    const free = [];
    for (const [a, b] of used) { if (a - gap > x) free.push([x, a - gap]); x = Math.max(x, b + gap); }
    if (geo.xR > x) free.push([x, geo.xR]);
    for (const [a0, b0] of free) {
      let a = a0;
      while (b0 - a >= g * COVER.bitMin) {
        const k = r * 977 + i++, len = Math.min(b0 - a, g * (COVER.bitMin + (COVER.bitMax - COVER.bitMin) * tapRand(T.seed, 41, k)));
        const rest = b0 - a - len;
        const w = rest < g * COVER.bitMin + gap ? b0 - a : len;   // 남는 게 토막 하나보다 짧으면 이 토막을 끝까지
        if (tapRand(T.seed, 44, k) < COVER.bits) bits.push({ r, a, b: a + w, dir: even(r) ? 1 : -1, rb: ribbonOf(whoAt(r, (a + a + w) / 2)), o: tapRand(T.seed, 43, k) * L });
        a += w + gap;
      }
    }
  }
  }
  for (const { r, a, b, dir, rb, o } of bits) straight(rb, o, dir > 0 ? a : b, dir, b - a, y0 + r * pitch + V);
  // 4) 그리기
  const fell = F.fell ?? -1e9, live = F.live, cand = [];
  let head = null;
  for (const { threads } of paths) for (const th of threads) {
    const { rb, rows, c, q } = th, key = c + ":" + q, lim = live && live.key === key ? live.lim : Infinity;
    let s = 0, total = 0;
    for (const { dir, xs, xe, kind } of rows) { total += Math.max(0, dir * (xe - xs)); if (!kind) break; total += Math.PI * rm; }
    // c: 짤 후보 = 화면 안에 다 들어오고(a면 천 안) 로고 위쪽 끝보다 아래까지 오는 실
    const rA = rows[0].r, rZ = rows[rows.length - 1].r, yA = y0 + rA * pitch + V, yZ = y0 + rZ * pitch + V;
    if (rA >= fell && yA - ext > 0 && yZ + ext < vh) cand.push({ key, total, r: rA });
    for (const { r, dir, xs, xe, kind } of rows) {
      const y = y0 + r * pitch + V, len = dir * (xe - xs), on = r >= fell;
      if (s >= lim) break;
      if (on) straight(rb, s, xs, dir, Math.min(len, lim - s), y);
      if (lim < Infinity && lim >= s && lim < s + Math.max(0, len)) head = { x: xs + dir * (lim - s), y, c: rb.color };
      s += Math.max(0, len);
      if (!kind) break;
      if (s >= lim) break;
      if (on && r + 1 >= fell) turn(rb, s, kind, xe, y, dir, Math.min(Math.PI * rm, lim - s));
      if (lim < Infinity && lim >= s && lim < s + Math.PI * rm) {
        const f = (lim - s) / rm, cy = y + rm;
        if (kind === "u" || f <= H) { const a = dir > 0 ? -H + f : -H - f; head = { x: xe + rm * Math.cos(a), y: cy + rm * Math.sin(a), c: rb.color }; }
        else { const p = f - H, cx2 = xe + dir * 2 * rm, a = dir > 0 ? Math.PI - p : p; head = { x: cx2 + rm * Math.cos(a), y: cy + rm * Math.sin(a), c: rb.color }; }
      }
      s += Math.PI * rm;
    }
    if (live && live.key === key) live.total = total;
  }
  F.cand = cand;
  if (head) {                                              // 북: 짜이는 실 머리의 세로 막대(쓰는 단 커서와 같은 기호)
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = cssVar("--ink") || "#111";
    ctx.fillRect(Math.round(head.x) - 1, head.y - ext - g * 0.2, 2, 2 * ext + g * 0.4);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
}
// 한 장면: 세로실(제자리) + 길 위의 실. F.y = 끌려간 거리(px)
// 글자 외곽 비킴: 로고 글자 모양 + 버튼 글자·위아래 괄호를 COVER.knock만큼 부풀린 모양(외곽선을 굵게 그어). 화면 한 장 크기로 한 번 그려 둠
function coverKnock(F) {
  if (F.knock !== undefined) return F.knock;
  const m = cover.el && cover.el.querySelector(".cvMark"), lg = m && m.querySelector(".logo"), bt = m && m.querySelector("button"), dd = $("kmuLogo")?.querySelector("path")?.getAttribute("d");
  if (!lg || !bt || !dd) return null;
  const o = F.cv.getBoundingClientRect(), a = lg.getBoundingClientRect(), b = bt.getBoundingClientRect();
  if (!a.width || !b.width) return null;                                  // 아직 안 보임 → 다음 장면에 다시 잼
  const fe = FS * COVER.feather, p = FS * COVER.knock + fe / 2, d = F.d, c = document.createElement("canvas");   // 페더 폭의 반만큼 더 부풀려 글자 둘레 COVER.knock 안은 다 비게
  c.width = F.cv.width; c.height = F.cv.height;
  const g = c.getContext("2d");
  g.fillStyle = g.strokeStyle = "#000"; g.lineJoin = g.lineCap = "round";
  const sx = a.width / 182.93303, sy = a.height / 25.69017, path = new Path2D(dd);   // 로고: symbol 경로(viewBox 182.93 × 25.69)
  g.setTransform(d * sx, 0, 0, d * sy, d * (a.left - o.left), d * (a.top - o.top));
  g.fill(path); g.lineWidth = (2 * p) / sx; g.stroke(path);
  g.setTransform(d, 0, 0, d, -d * o.left, -d * o.top);
  const sp = bt.querySelector("span"), tn = sp && [...sp.childNodes].find((n) => n.nodeType === 3), cs = getComputedStyle(bt), fs = parseFloat(cs.fontSize);
  g.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`; g.textBaseline = "alphabetic"; g.lineWidth = 2 * p;
  if (tn) for (let i = 0; i < tn.length; i++) {                           // 버튼 글자: 글자마다 화면 자리에
    const ch = tn.data[i];
    if (!ch.trim()) continue;
    const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1);
    const q = r.getBoundingClientRect(), mm = g.measureText(ch);
    const y = q.top + (q.height - (mm.fontBoundingBoxAscent + mm.fontBoundingBoxDescent)) / 2 + mm.fontBoundingBoxAscent;
    g.fillText(ch, q.left, y); g.strokeText(ch, q.left, y);
  }
  const bw = parseFloat(getComputedStyle(bt).getPropertyValue("--bw")) || 1.3, leg = parseFloat(getComputedStyle(bt, "::before").height) || fs * 0.28, h = bw / 2;                                        // 위아래 괄호(style.css .menu button::before/::after: 꺾인 끝 .28em, 1.3px)
  g.lineWidth = bw + 2 * p; g.beginPath();
  g.moveTo(b.left + h, b.top + leg); g.lineTo(b.left + h, b.top + h); g.lineTo(b.right - h, b.top + h); g.lineTo(b.right - h, b.top + leg);
  g.moveTo(b.left + h, b.bottom - leg); g.lineTo(b.left + h, b.bottom - h); g.lineTo(b.right - h, b.bottom - h); g.lineTo(b.right - h, b.bottom - leg);
  g.stroke();
  // 페더: 지우는 모양을 한 번만 흐리게 그려 둠(장면마다 다시 흐리지 않음)
  const f = document.createElement("canvas"); f.width = c.width; f.height = c.height;
  const fg = f.getContext("2d"); fg.filter = `blur(${(fe / 2) * d}px)`; fg.drawImage(c, 0, 0);
  return (F.knock = f);
}
// ---------- m: 산 모양으로 차오름 ----------
function moundLayout(F) {
  const { g, pitch, xL, xR } = F.geo, vh = F.vh, ext = F.ext, rm = pitch / 2, R = rm + ext, N = F.seq.length;
  const cw = Math.max(2, g / 2), X0 = xL - R, nc = Math.ceil((xR + R - X0) / cw);
  const y0 = vh - pitch * 0.35, K = Math.max(1, Math.floor((y0 - ext) / pitch) + 1);
  const h = new Int16Array(nc), own = new Int32Array(nc).fill(-1), Rn = mulberry(4241 + N * 977), M = [];
  const cx = (j) => X0 + j * cw;
  const mark = (lo, hi, k, id, deps) => { for (let j = Math.max(0, Math.floor((lo - X0) / cw)); j <= Math.min(nc - 1, Math.ceil((hi - X0) / cw) - 1); j++) { if (deps && own[j] >= 0) deps.add(own[j]); if (h[j] < k + 1) { h[j] = k + 1; own[j] = id; } } };
  for (let guard = 0; guard < 4000; guard++) {
    const runs = [];
    let hmin = 1e9;
    for (let j = 0; j < nc;) { let e = j; while (e + 1 < nc && h[e + 1] === h[j]) e++; if (h[j] < K) { runs.push([j, e, h[j]]); hmin = Math.min(hmin, h[j]); } j = e + 1; }
    if (!runs.length) break;
    let tw = 0; const ws = runs.map(([j, e, hr]) => { const w = (e - j + 1) * Math.exp(-(hr - hmin) / LAND_M.valley); tw += w; return w; });
    let u = Rn() * tw, ri = 0; while (u > ws[ri] && ri < runs.length - 1) { u -= ws[ri]; ri++; }
    const [j, e, hr] = runs[ri], avail = (e - j + 1) * cw;
    const fillUp = () => { const nb = Math.min(j > 0 ? h[j - 1] : K, e < nc - 1 ? h[e + 1] : K); const to = Math.max(hr + 1, nb); for (let q = j; q <= e; q++) h[q] = to; };
    if (avail < 2 * R + g * LAND_M.minSpan) { fillUp(); continue; }     // 산이 못 설 만큼 좁은 골짜기는 그 높이까지 비워 둔 채 올림
    const id = M.length, p = id % N, th = threadOf(F.seq[p]);
    const tl = th.cs.reduce((a, ch) => a + plyOf(ch).a, 0) * g;
    const budget = Math.max(g * LAND_M.lenMin, Math.min(g * LAND_M.lenMax, tl * LAND_M.k));
    const stl = g * (LAND_M.stMin + (LAND_M.stMax - LAND_M.stMin) * Rn()), str = g * (LAND_M.stMin + (LAND_M.stMax - LAND_M.stMin) * Rn());
    const W = Math.max(g * 6, Math.min(avail - 2 * R, Math.sqrt((stl + str) * budget)));
    const a = cx(j) + R + Rn() * (avail - 2 * R - W), b = a + W;
    const rows = [];
    let len = 0;
    for (let i = 0; ; i++) {
      const k = hr + i; if (k >= K) break;
      const ai = a + stl * Math.floor((i + 1) / 2), bi = b - str * Math.floor(i / 2);
      if (bi - ai < g * LAND_M.minSpan) break;
      if (i > 0 && len >= budget && i % 2 === 0) break;
      rows.push({ k, a: ai, b: bi, dir: i % 2 ? -1 : 1, y: y0 - k * pitch });
      len += bi - ai;
    }
    if (!rows.length) { fillUp(); continue; }
    len += (rows.length - 1) * Math.PI * rm;
    const deps = new Set();
    rows.forEach((r, i) => {
      const nx = i + 1 < rows.length, rArc = (i % 2 === 0 && nx) || (i % 2 === 1), lArc = (i % 2 === 1 && nx) || (i % 2 === 0 && i > 0);
      mark(r.a - (lArc ? R : 0), r.b + (rArc ? R : 0), r.k, id, i === 0 ? deps : null);
    });
    M.push({ p, rows, len, deps: [...deps], rb: null });
  }
  // 시간표: 산 i는 앞 산이 overlap만큼 짜인 뒤, 그리고 밑에 깔린 산이 다 짜인 뒤에 출발. 길이 단위로 잰 뒤 다 차는 데 LAND_M.sec초가 되게
  let t = 0;
  M.forEach((m, i) => {
    const prev = i ? M[i - 1] : null;
    m.t0 = Math.max(prev ? prev.t0 + prev.len * LAND_M.overlap : 0, ...m.deps.map((d) => M[d].t0 + M[d].len));
    m.t1 = m.t0 + m.len; t = Math.max(t, m.t1);
  });
  return { M, T: t || 1, v: (t || 1) / LAND_M.sec, done: null, doneN: 0, fin: new Uint8Array(M.length), mk: -1 };
}
function triLayout(F, cycle) {
  const { g, pitch, xL, xR } = F.geo, vw = F.vw, vh = F.vh, ext = F.ext, rm = pitch / 2, R = rm + ext, N = F.seq.length;
  const gh = Math.sqrt(Math.max(0, R * R - rm * rm)) + g * 0.1, H = LAND_P.band, st = g * LAND_P.st;
  const w0 = 2 * gh + 6 * st + g * LAND_P.span, P = 2 * w0 + 2 * st * (H - 1);
  const y0 = vh - pitch * 0.35, K = Math.max(1, Math.floor((y0 - ext) / pitch) + 1), nb = Math.ceil(K / H);
  const zones = [];
  for (let b = 0; b < nb; b++) {
    const off = vw / 2 + (b % 2 ? P / 2 : 0), n0 = Math.floor((xL - off) / P) - 1, n1 = Math.ceil((xR - off) / P) + 1;
    for (let n = n0; n <= n1; n++) for (const up of [true, false]) {   // up = Δ(가운데 off + nP), 아니면 ∇(그 오른쪽 반 칸)
      const c = off + n * P + (up ? 0 : P / 2);
      const wd = (kk) => { kk = Math.max(0, Math.min(H - 1, kk)); return up ? w0 + 2 * st * (H - 1 - kk) : w0 + 2 * st * kk; };
      const Lb = (kk) => c - wd(kk) / 2, Rb = (kk) => c + wd(kk) / 2;
      const lo = (i0, i1) => Math.max(...[i0 - 1, i0, i1, i1 + 1].map(Lb)), hi = (i0, i1) => Math.min(...[i0 - 1, i0, i1, i1 + 1].map(Rb));
      const rows = [];
      for (let i = 0; i < H; i++) {
        const k = b * H + i; if (k >= K) break;
        const rp = i % 2 === 0 ? [i, i + 1] : [i - 1, i], lp = i % 2 === 1 ? [i, i + 1] : [i - 1, i];   // 오른쪽 꺾임은 (짝, 홀) 올, 왼쪽은 (홀, 짝) 올이 나눠 씀
        let a = i === 0 || (i === H - 1 && i % 2 === 1 && H % 2 === 0 && false) ? Math.max(Lb(i), Lb(i + 1)) + gh : lo(...lp) + gh;
        let bb = hi(...rp) + 0 - gh;
        a = Math.max(a, xL); bb = Math.min(bb, xR);
        if (bb - a < g * 1.5) break;
        rows.push({ k, a, b: bb, dir: i % 2 ? -1 : 1, y: y0 - k * pitch });
      }
      // 꺾임 자리가 맞게: 오른쪽 꺾임 짝(i, i+1)은 같은 오른쪽 끝, 왼쪽 꺾임 짝은 같은 왼쪽 끝
      for (let i = 0; i + 1 < rows.length; i++) { if (i % 2 === 0) rows[i].b = rows[i + 1].b = Math.min(rows[i].b, rows[i + 1].b); else rows[i].a = rows[i + 1].a = Math.max(rows[i].a, rows[i + 1].a); }
      if (!rows.length || rows.some((r) => r.b - r.a < g)) continue;
      const len = rows.reduce((t, r) => t + r.b - r.a, 0) + (rows.length - 1) * Math.PI * rm;
      zones.push({ b, c, rows, len, x0: Math.min(...rows.map((r) => r.a)) - R, x1: Math.max(...rows.map((r) => r.b)) + R });
    }
  }
  // 순서: 아래 층부터, 같은 층은 가운데에서 가까운 것부터. 위 층 실은 밑에 겹치는 아래 층 실이 다 짜인 뒤에 출발
  const pri = (z) => z.b * P * LAND_P.slope + Math.abs(z.c - vw / 2);
  zones.sort((u, v) => pri(u) - pri(v));
  const M = zones.map((z, id) => ({ p: ((cycle * zones.length + id) % N + N) % N, rows: z.rows, len: z.len, b: z.b, x0: z.x0, x1: z.x1, rb: null }));
  let T = 0;
  M.forEach((m, i) => {
    const prev = i ? M[i - 1] : null;
    let t0 = prev ? prev.t0 + prev.len * LAND_P.overlap : 0;
    for (const q of M.slice(0, i)) if (q.b === m.b - 1 && q.x1 > m.x0 && q.x0 < m.x1) t0 = Math.max(t0, q.t1);
    m.t0 = t0; m.t1 = t0 + m.len; T = Math.max(T, m.t1);
  });
  return { M, T: T || 1, v: (T || 1) / LAND_P.sec, done: null, fin: new Uint8Array(M.length) };
}
// Geodeup 글자 하나의 모듈 칸(6줄 × 글자 폭만큼): 모듈 가운데 둘레에 획이 있으면 찬 칸
const modOf = (() => {
  const E = 120, c = document.createElement("canvas"), m = new Map(), XS = [0.0875, 0.2475, 0.4075, 0.5875, 0.7475, 0.9075];
  c.width = E * 1.6; c.height = E * 2;
  const x = c.getContext("2d", { willReadFrequently: true });
  return (ch) => {
    if (m.has(ch)) return m.get(ch);
    const a = adv(ch, E) / E, base = E;
    x.clearRect(0, 0, c.width, c.height); x.font = `${E}px "Geodeup2"`; x.fillStyle = "#000"; x.fillText(ch, 0, base);
    const cols = XS.filter((v) => v < a - 0.02);
    const xs = cols;
    const on = PLY_ROWS.map((cy) => cols.map((cx) => { const d = x.getImageData(Math.round((cx - 0.04) * E), Math.round(base + (cy - 0.04) * E), Math.round(0.08 * E), Math.round(0.08 * E)).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) return true; return false; }));
    const out = { n: cols.length, on, xs, a };
    m.set(ch, out);
    return out;
  };
})();
function glyphLayout(F, start) {
  const { g, pitch, xL, xR } = F.geo, vw = F.vw, vh = F.vh, ext = F.ext, rm = pitch / 2, R = rm + ext, N = F.seq.length;
  const mw = pitch, em = mw / 0.16;   // 모듈 한 칸 = 올 하나 높이, 글자 크기는 Geodeup 모듈 간격(0.16em)에서(글자 사이도 Geodeup 자간 그대로)
  const y0 = vh - pitch * 0.35, K = Math.max(1, Math.floor((y0 - ext) / pitch) + 1), lh = 6 + LAND_G.line;
  // 글자 줄기: 오래된 글부터 그 사람 실 글자(띄어쓰기·실에 없는 글자는 빠짐)를 차례로, 끝나면 처음부터
  const stream = [];
  F.seq.forEach((i, kk) => threadOf(i).cs.forEach((ch) => stream.push({ p: kk, ch })));
  if (!stream.length) return { M: [], T: 1, v: 1, done: null, fin: new Uint8Array(0), used: 0 };
  let pos = start, used = 0;
  const M = [];
  for (let line = 0; line * lh < K; line++) {
    const kb = line * lh, items = [];
    let w = 0;
    for (;;) {
      const it = stream[pos % stream.length], md = modOf(it.ch), gw = md.a * em;
      if (!md.n) { pos++; used++; continue; }
      if (w + gw > xR - xL + 0.18 * em) break;
      w += gw; items.push({ ...it, md, gw }); pos++; used++;
      if (items.length > 400) break;
    }
    let x = vw / 2 - (w - 0.18 * em) / 2 - 0.0875 * em + mw / 2;   // 글자들의 잉크 폭을 화면 가운데에
    for (const it of items) {
      const rows = [], cxs = it.md.xs.map((v) => x + v * em), A = cxs[0] - mw / 2, B = cxs[cxs.length - 1] + mw / 2;
      for (let i = 0; i < 6; i++) {                       // 아래 모듈 줄(6번째)부터 짬
        const k = kb + i; if (k >= K) break;
        const r = 5 - i, spans = [];
        it.md.on[r].forEach((v, j) => { if (!v) return; const a = cxs[j] - mw / 2, b2 = cxs[j] + mw / 2; if (spans.length && b2 - mw - spans[spans.length - 1][1] < mw * 0.2) spans[spans.length - 1][1] = b2; else spans.push([a, b2]); });
        rows.push({ k, a: A, b: B, dir: i % 2 ? -1 : 1, y: y0 - k * pitch, spans, r });
      }
      // 꺾임은 그 쪽 끝 모듈이 찬 줄에서만 보임(빈 끝에서는 실이 세로실 뒤에서 돎)
      rows.forEach((row, i) => { const nx = rows[i + 1]; if (!nx) return; const side = row.dir > 0 ? it.md.n - 1 : 0; row.turnVis = it.md.on[row.r][side] && it.md.on[nx.r][side]; });
      if (rows.length) M.push({ p: it.p, rows, len: rows.reduce((t, r) => t + r.b - r.a, 0) + (rows.length - 1) * Math.PI * rm, b: line, c: (A + B) / 2, x0: A - R, x1: B + R, rb: null });
      x += it.gw;
    }
  }
  // 순서: 아래 줄부터, 같은 줄은 가운데에서 가까운 글자부터. 위 줄 글자는 밑에 겹치는 글자가 다 짜인 뒤에 출발
  const P = (xR - xL) / 6, pri = (z) => z.b * P * LAND_P.slope + Math.abs(z.c - vw / 2);
  M.sort((u, v) => pri(u) - pri(v));
  let T = 0;
  M.forEach((m, i) => {
    const prev = i ? M[i - 1] : null;
    let t0 = prev ? prev.t0 + prev.len * LAND_P.overlap : 0;
    for (const q of M.slice(0, i)) if (q.b === m.b - 1 && q.x1 > m.x0 && q.x0 < m.x1) t0 = Math.max(t0, q.t1);
    m.t0 = t0; m.t1 = t0 + m.len; T = Math.max(T, m.t1);
  });
  return { M, T: T || 1, v: (T || 1) / LAND_P.sec, done: null, fin: new Uint8Array(M.length), used };
}
function stripLayout(F, start) {
  // 작가(같은 날): "한번에 끝에서 끝까지 이동하게 하지 말고, 패턴은 패턴대로 만들어지게하고, 웬만하면 실을 이어. 나머지는 나머지대로 따로 엮이게"
  // → 한 올을 무늬 칸(hi)과 나머지(lo) 토막으로 나누고, 토막마다 따로 지나감(태피스트리의 부분 씨실). 위 올에 같은 쪽 끝이 같은 자리인 같은 종류 토막이 있으면
  //   그 끝에서 꺾어 이어지고(실 하나가 제 구역 안에서 오감), 끝이 어긋나면 끊고 새 실. 안쪽 경계의 꺾임은 납작하게(LAND_S.sq) 눌러 이웃 구역을 덜 침범.
  //   모든 실이 올마다 같은 박자로 함께 한 올씩 올라감(북 여러 개).
  const { g, pitch } = F.geo, vw = F.vw, vh = F.vh, ext = F.ext, rm = pitch / 2;
  const mr = LAND_S.rows, mw = pitch * mr, ax = vw / 2, gc = mw * LAND_S.axis / 2, A = F.geo.xL, B = F.geo.xR;
  const ins = (rm + ext) * LAND_S.sq + g * 0.25;           // 안쪽 경계에서 곧은 실이 멈추는 자리(꺾임이 들어갈 몫)
  const y0 = vh - pitch * 0.35, K = Math.max(1, Math.floor((y0 - ext) / pitch) + 1);
  const stream = [];
  F.seq.forEach((i, kk) => threadOf(i).cs.forEach((ch) => stream.push({ p: kk, ch })));
  if (!stream.length) return { M: [], T: 1, v: 1, done: null, fin: new Uint8Array(0), used: 0 };
  let pos = start, used = 0, k = 0;
  const R = [];                                            // 올마다 { p, spans }
  while (k < K && used < 400) {
    const it = stream[pos % stream.length], md = modOf(it.ch); pos++; used++;
    if (!md.n) continue;
    for (let cc = md.n - 1; cc >= 0 && k < K; cc--) {       // 글자 열(읽는 순서 왼→오)이 화면 위→아래 → 아래 열부터
      const spans = [];
      const add = (a, b2) => { if (spans.length && Math.abs(spans[spans.length - 1][1] - a) < 1e-6) spans[spans.length - 1][1] = b2; else spans.push([a, b2]); };
      for (let r = 5; r >= 0; r--) if (md.on[r][cc]) add(ax - gc - (r + 1) * mw, ax - gc - r * mw);   // 왼쪽 절반: 글자 윗줄(r=0)이 축 쪽
      for (let r = 0; r < 6; r++) if (md.on[r][cc]) add(ax + gc + r * mw, ax + gc + (r + 1) * mw);     // 오른쪽 절반 = 거울상
      for (let q = 0; q < mr && k < K; q++, k++) R.push({ p: it.p, spans });
    }
    for (let q = Math.round(LAND_S.gap * mr); q > 0 && k < K; q--, k++) R.push({ p: it.p, spans: [] });   // 글자 사이 올(무늬 없음)
  }
  // 올마다 토막: 무늬(hi)와 그 나머지(lo)
  const segs = R.map((row, kk) => {
    const out = []; let x = A;
    for (const [a, b2] of row.spans) { if (a > x + 1e-6) out.push({ x0: x, x1: a, tone: "lo" }); out.push({ x0: a, x1: b2, tone: "hi" }); x = b2; }
    if (B > x + 1e-6) out.push({ x0: x, x1: B, tone: "lo" });
    out.forEach((sg) => { sg.k = kk; sg.p = row.p; });
    return out.filter((sg) => sg.x0 <= A + 1e-6 || sg.x1 >= B - 1e-6 || sg.x1 - sg.x0 >= 2 * ins + g * 2);   // 꺾임 둘이 들어갈 폭이 안 되는 좁은 틈(가운데 축 등)은 비워 둠 = 세로실만
  });
  // 이어 짜기: 올 k(방향 d)의 나가는 끝과 같은 자리에 같은 쪽 끝이 있는 위 올 같은 종류 토막이면 꺾어서 이음
  const M = [], hash = (a) => { a = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b); a ^= a >>> 13; return ((a >>> 0) % 997) / 997; };
  segs.forEach((row, kk) => row.forEach((sg) => {
    if (sg.used) return;
    const rows = [];
    let cur = sg, kc = kk;
    while (cur) {
      cur.used = true;
      const dir = kc % 2 ? -1 : 1;
      const a = cur.x0 <= A + 1e-6 ? A : cur.x0 + ins, b2 = cur.x1 >= B - 1e-6 ? B : cur.x1 - ins;
      const row2 = { k: kc, a, b: Math.max(a + g * 0.5, b2), dir, y: y0 - kc * pitch, sq: 1 };
      rows.push(row2);
      const e = dir > 0 ? cur.x1 : cur.x0, up = segs[kc + 1];
      const nx = up && up.find((u) => !u.used && u.tone === cur.tone && Math.abs((dir > 0 ? u.x1 : u.x0) - e) < 1e-6);
      if (nx) row2.sq = (e <= A + 1e-6 || e >= B - 1e-6) ? 1 : LAND_S.sq;   // 식서는 둥근 반원, 안쪽 경계는 납작하게
      cur = nx; kc++;
    }
    const len = rows.reduce((t, r) => t + r.b - r.a, 0) + (rows.length - 1) * Math.PI * rm;
    M.push({ p: sg.p, tone: sg.tone, rows, len, t0: kk, t1: kk + rows.length, o0: hash(M.length * 131 + kk) * F.geo.L, rb: null });
  }));
  M.forEach((m) => { m.rate = m.len / (m.t1 - m.t0); });
  return { M, T: K, v: K / LAND_P.sec, done: null, fin: new Uint8Array(M.length), used };
}
function groundRibbon(F) {                                // w 바탕 실: 전시 이름(LAND_W.text)을 같은 방식(글자 + 축 기준 반전본)으로
  let rb = F.cache.get("ground");
  if (rb) return rb;
  const { g, L } = F.geo, d = F.d, offs = F.offs, ext = F.ext, t = F.t, cs = [...LAND_W.text].filter(isThread), glyphs = [];
  for (let x = 0, n = 0; x < L; n++) { const P = plyOf(cs[n % cs.length]); glyphs.push({ x, P }); x += P.a * g; }
  const cv = document.createElement("canvas"); cv.width = Math.ceil(L * d); cv.height = Math.ceil(ext * 2 * d);
  const c = cv.getContext("2d"), col = toneHex(LAND_W.color, LAND_W.tone);
  c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = col;
  for (const { x, P } of glyphs) P.rows.forEach((runs, j) => { for (const [u0, u1] of runs) for (const sg of [1, -1]) c.fillRect(x + u0 * g, ext + sg * offs[j] - t / 2, (u1 - u0) * g, t); });
  rb = { cv, glyphs, color: col };
  F.cache.set("ground", rb);
  return rb;
}
function wLayout(F) {
  // 세로 = 시간: 화면 위 끝 = 지금, 아래 끝 = hours시간 전. 바탕 실(시간)은 방문객과 상관없이 고른 간격으로 늘 짜여 있고,
  // 방문객 실은 남긴 시각 자리에 그 위로 들어감(같은 시간대에 몰리면 겹쳐 진해짐). 아무도 안 온 시간 = 바탕 실만.
  const { g, xL, xR, rm } = F.geo, vh = F.vh, ext = F.ext, N = F.seq.length, W = LAND_W, Lrow = xR - xL;
  const at = F.seq.map((i) => entries[i].at || 0);
  const now = DEMO !== null && N ? Math.max(...at) + 10 * 60000 : Date.now(), span = W.hours * 3600000, t0w = now - span;
  const yBot = vh - ext - g * 0.5, yTop = ext + g * 0.5, yOf = (tm) => yBot - ((tm - t0w) / span) * (yBot - yTop);
  const M = [], mn = (tm) => (tm - t0w) / 60000;            // 진행은 분 단위(아래 = 처음)
  const push = (m) => { m.rate = m.len / Math.max(1e-3, m.t1 - m.t0); M.push(m); };
  // 바탕 실: 화면 높이를 글자 W.pitch배 간격으로 나눈 올들, 한 가닥이 오가며 이어짐
  const nG = Math.max(2, Math.round((yBot - yTop) / (g * W.pitch))), dG = span / nG;
  let o = 0;
  for (let k = 0; k <= nG; k++) {
    const tm = t0w + k * dG, y = yOf(tm), tail = k < nG, tr = Math.max(0.5, (y - yOf(tm + dG)) / 2);
    const row = { k, a: xL, b: xR, dir: k % 2 ? -1 : 1, y, tr, sq: Math.min(1, rm / tr) };
    const len = Lrow + (tail ? Math.PI * tr : 0);
    push({ ground: true, layer: 0, p: 0, rows: [row], tail, len, t0: mn(tm), t1: mn(tm + dG), o0: o, rb: null });
    o += len;
  }
  // 방문객 실: 창 안에 남긴 글만. 이어진 글끼리는 한 가닥(꺾임 고리 = 다음 사람까지 걸린 시간), gapMin분 넘게 비면 끊음
  const ks = at.map((_, k) => k).filter((k) => at[k] >= t0w && at[k] <= now);
  o = 0;
  ks.forEach((k, j) => {
    const nx = ks[j + 1], tail = nx != null && (at[nx] - at[k]) / 60000 <= W.gapMin, y = yOf(at[k]);
    const tr = tail ? Math.max(0.5, (y - yOf(at[nx])) / 2) : 0.5;
    const row = { k, a: xL, b: xR, dir: j % 2 ? -1 : 1, y, tr, sq: Math.min(1, rm / tr) };
    const len = Lrow + (tail ? Math.PI * tr : 0), t1 = tail ? mn(at[nx]) : mn(at[k]) + dG / 60000;
    push({ layer: 1, p: k, rows: [row], tail, len, t0: mn(at[k]), t1: Math.max(t1, mn(at[k]) + W.minPass), o0: o, rb: null });
    o += len;
  });
  const T = W.hours * 60;
  return { M, T, v: T / W.sec, done: null, fin: new Uint8Array(M.length), used: N };
}
function drawMound(ctx, F, m, lim) {
  const { g, pitch } = F.geo, d = F.d, ext = F.ext, rm = pitch / 2, H = Math.PI / 2, L = F.geo.L;
  const rb = m.ground ? groundRibbon(F) : m.tone ? ribbonOf(m.p, m.tone) : (m.rb || (m.rb = ribbonOf(m.p))), S0 = m.o0 || 0;   // s: 실마다 제 색조(hi/lo)
  const runs = (o, len, fn) => { let a2 = ((o % L) + L) % L, dn = 0; while (dn < len - 1e-6) { const w = Math.min(len - dn, L - a2); fn(a2, dn, w); dn += w; a2 = 0; } };
  let s = 0, head = null;
  ctx.globalAlpha = COVER.weftA; ctx.lineCap = "butt"; ctx.lineWidth = F.t;
  m.rows.forEach((r, i) => {
    if (s >= lim) return;
    const len = r.b - r.a, xs = r.dir > 0 ? r.a : r.b, dl = Math.min(len, lim - s);
    // spans가 있으면(p: 모듈이 찬 칸) 그 구간에서만 실이 보임 — 실은 끊기지 않고 지나가므로 무늬 자리(s)는 그대로 이어짐
    for (const [xa, xb] of r.spans || [[r.a, r.b]]) {
      const u0 = Math.max(0, r.dir > 0 ? xa - xs : xs - xb), u1 = Math.min(dl, r.dir > 0 ? xb - xs : xs - xa);
      if (u1 <= u0) continue;
      runs(S0 + s + u0, u1 - u0, (o, dn, w) => {
        ctx.setTransform(r.dir * d, 0, 0, d, (xs + r.dir * (u0 + dn)) * d, (r.y - ext) * d);
        ctx.drawImage(rb.cv, o * d, 0, Math.min(w * d, rb.cv.width - o * d), rb.cv.height, 0, 0, w, ext * 2);
      });
    }
    if (lim < s + len) head = [xs + r.dir * (lim - s), r.y];
    s += len;
    if ((i + 1 >= m.rows.length && !m.tail) || s >= lim) return;
    // 꺾임: 이 올 끝에서 반원으로 위 올로(오른쪽 끝 = 오른쪽으로 돎, 왼쪽 끝 = 왼쪽으로)
    const tr = r.tr || rm;                                  // w: 꺾임 세로 반지름이 올마다 다름
    const e = r.dir > 0 ? r.b : r.a, cy = r.y - tr, al = Math.min(Math.PI * tr, lim - s), ang = (f) => r.dir > 0 ? H - f : H + f;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.strokeStyle = rb.color;
    const sq = r.sq || 1;                                  // 납작한 꺾임(가로로 눌린 반타원)
    if (r.turnVis !== false) runs(S0 + s, al, (o, dn, w) => {
      for (const { x, P } of rb.glyphs) {
        if (x > o + w || x + P.a * g < o) continue;
        P.rows.forEach((rr6, j) => {
          for (const [v0, v1] of rr6) {
            const a0 = Math.max(o, x + v0 * g), a1 = Math.min(o + w, x + v1 * g);
            if (a1 <= a0) continue;
            const f0 = (dn + a0 - o) / tr, f1 = (dn + a1 - o) / tr;
            for (const sg of [1, -1]) {
              const rr = tr + sg * F.offs[j];
              if (rr <= F.t) continue;
              ctx.beginPath(); if (sq === 1) ctx.arc(e, cy, rr, ang(f0), ang(f1), r.dir > 0); else ctx.ellipse(e, cy, rr * sq, rr, 0, ang(f0), ang(f1), r.dir > 0); ctx.stroke();
            }
          }
        });
      }
    });
    if (lim < s + Math.PI * tr && r.turnVis !== false) { const a2 = ang((lim - s) / tr); head = [e + tr * sq * Math.cos(a2), cy + tr * Math.sin(a2)]; }
    s += Math.PI * tr;
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  return head;
}
function drawCoverMound(F) {
  const ctx = F.cv.getContext("2d"), Q = F.mound || (F.mound = LV.w ? wLayout(F) : LV.s ? stripLayout(F, F.mPos || 0) : LV.t ? triLayout(F, F.mCycle || 0) : LV.p ? glyphLayout(F, F.mPos || 0) : moundLayout(F)), t = (F.mT || 0) * Q.v;
  if (LV.p && F.mDrop != null) {                         // p: 다 찬 천이 아래로 내려가 비워짐(방명록 완료 때 옆 실처럼 박자마다 한 칸씩)
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, F.cv.width, F.cv.height);
    if (F.warps) ctx.drawImage(F.warps, 0, 0);
    if (Q.done) ctx.drawImage(Q.done, 0, Math.round(F.mDrop * F.d));
    return;
  }
  const mk = () => { const c = document.createElement("canvas"); c.width = F.cv.width; c.height = F.cv.height; return c; };
  if (!Q.done) Q.done = mk();
  if (!Q.done1) Q.done1 = mk();                          // 층 1(w 방문객 실)은 바탕 위에 따로 — 짜인 순서와 상관없이 늘 위
  const dl = (m) => (m.layer ? Q.done1 : Q.done).getContext("2d");
  Q.M.forEach((m, i) => { if (!Q.fin[i] && t >= m.t1) { drawMound(dl(m), F, m, Infinity); Q.fin[i] = 1; } });   // 다 짜인 산은 한 번만 그려 둠
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, F.cv.width, F.cv.height);
  if (F.warps) ctx.drawImage(F.warps, 0, 0);
  const heads = [];
  for (const L of [0, 1]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L ? Q.done1 : Q.done, 0, 0);
    Q.M.forEach((m, i) => { if ((m.layer || 0) === L && !Q.fin[i] && t >= m.t0) { const hd = drawMound(ctx, F, m, (t - m.t0) * (m.rate || 1)); if (hd) heads.push(hd); } });
  }
  ctx.setTransform(F.d, 0, 0, F.d, 0, 0); ctx.fillStyle = cssVar("--ink") || "#111";   // 북 = 짜이는 실 머리의 세로 막대
  for (const [x, y] of heads) ctx.fillRect(Math.round(x) - 1, y - F.ext - F.geo.g * 0.2, 2, 2 * F.ext + F.geo.g * 0.4);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  F.mFull = t >= Q.T;
}
function moundReset(F) { if (!F) return; F.mT = 0; F.mK = -1; F.mFull = false; F.mDrop = null; if (LV.w) F.mound = null; if (F.mound) { F.mound.done = null; F.mound.done1 = null; F.mound.fin.fill(0); } F.dirty = true; }   // w: 뜰 때마다 '지금'에 맞춰 다시 놓음
// g = GRID 그림을 랜딩에(작가 2026-12-16 "방명록도, grid에 있는 그래픽을 랜딩에 넣어보자" → "grid에서 이름은 빼자"
//  → "실 크기를 키우고, 일단, 아무것도 안적혀있어도, 배경은 차있게 할거야. 그리고, 애니메이션 일단 없애자"
//  → "여백에 실을 넣자는게 아니라, 아래에서위까지 방명록이 전부 존재하게"
//  → "방명록의 위아래를 실 크기 딱 맞게할거고, 입력되면서 아래로 한칸씩 이동하는 애니메이션 재생되게"):
// GRID 줄(Geodeup 실 + 평직 교차, 이름표 없음)을 약 scale배로 키워 화면 맨 위 줄부터 맨 아래 줄까지 줄마다 후기 하나.
// 줄 수는 정수, 줄 높이 × 줄 수 = 화면 높이(위아래에 잘린 줄 없음) → 배율은 그에 맞춰 조금 바뀜.
// 위가 가장 최근, 아래로 갈수록 옛 글. 글이 줄 수보다 적으면 가장 최근부터 다시 되풀이. 바탕 실은 없음(여백은 날실만).
// 가로 자리 = GRID처럼 시간: 화면에 놓인 글들의 시간(GRID 날실 칸)을 화면 폭 x0~x1에 맞춰 줄임 → 몰린 때는 세로로 쌓이고 빈 때는 옆으로 건너뜀(계단)
// 움직임(작가 2026-12-16 "애니메이션 재생이 안되는데. 글을 쓰지 않아도, 계속 이미 썼던 글들이 반복해서 위로 쌓이게 할거야"):
// rest초 쉬고 → 모든 줄이 박자(BEAT.hold)마다 끊어 한 줄 내려가고(맨 아래 줄은 화면 밖으로) → 빈 맨 위 줄에 다음 글 실이 왼쪽부터 짜임 → 되풀이.
// 다음 글 = 가장 최근 다음엔 가장 오래된 글부터 다시(남긴 글 전체를 끝없이 돌며 위로 쌓음). 새 글이 생긴 뒤 랜딩이 뜨면 그 새 글이 맨 먼저 짜임
// 가로 자리 = 시간: 줄마다 앞 줄과의 시간 차(GRID 날실 칸)만큼 오른쪽으로, 화면 폭 x0~x1을 넘으면 왼쪽으로 돌아옴. 한 화면(줄 수)에 평균 한 번 가로지르게 줄임
const LAND_GR = { scale: 2.25,   /* 2 → 1.5(작가 2026-12-16 "랜딩에서 실 크기 줄여보자") → × 1.5 = 2.25("맞춰서 방명록 가로방향 실도 키울거야": 세로실 배수 warps.k와 같이) */ bal: { tip: 0.06, near: 0.08 },  rest: 1.2, down: 8, weave: 12, alpha: [0.45, 0.85], warps: { gap: 125 / 1080, fineDiv: 8, a: 0.6, fineA: 0.12, k: 1.5 } };   // k = 세로실 크기 배수(굵기·간격, 영수증 웹 drift.js와 같은 값, 작가 2026-12-16 "둘다 배경 세로실은 키울거고")   // 세로실 = 영수증 웹 랜딩(drift.js DRIFT.warps·warps())과 똑같이(작가 2026-12-16 "세로실도 영수증웹과 동일했으면 좋겠어"): 간격 = 화면 높이 × gap(최소 60px)을 화면 폭에 고르게, 그 사이 fineDiv등분, 진한 가닥 60%·흐린 가닥 12%, 굵기 WT. 날실 칸과 안 맞아서 실 위로 지나가는 날실 조각(평직)은 없앰   // alpha = 실 투명도 범위, 글마다 이 안에서 하나(작가 2026-12-16 "실을 좀만 흐리게 해보자. 영수증웹 랜딩에서처럼" — 영수증 랜딩 띠처럼 실마다 진하기가 조금씩 다름)   // rest = 쉼(초) · down = 내려가는 박자 수 · weave = 새 줄이 짜이는 박자 수 (Claude 값)
const gLoop = { n: null, base: 0, T: 0 };                                   // 랜딩 g 흐름: 글 수가 바뀌면 처음부터
// 랜딩 g의 기본 실(작가 2026-12-16 "지금 기본 실들을 넣자. 초반에 짧은 실들만 있을때, 긴 실도 임의로 넣자" → 질문 답: 글 = 과제전 수업명, 랜딩에만, 쌓이면 점점 줄어 없어짐).
// 수업명 하나 = 짧은 실, 두세 개를 이으면 긴 실(BI ④ 수업 실을 묶어 엮듯). 판(GRID·ROW)과 기록에는 안 들어감.
// 개수 = 화면 줄 수 − 남긴 글 수(0 아래면 없음) → 글이 화면을 채울 만큼 쌓이면 사라짐. 영문·"II"는 Geodeup 실에 없어 빠짐
const CLASS_NAMES = ["3D디지털그래픽스", "시각디자인워크숍 II", "경험디자인 II"];
function landList(R) {
  const N = entries.length, D = Math.max(0, R - N), key = N + "|" + D + "|" + (N ? entries[N - 1].at : 0);
  if (landList.key === key) return landList.v;
  const rnd = seededRandom(0x6a3d17), list = [];
  const defs = [];
  for (let k = 0; k < D; k++) {
    const u = rnd(), m = u < 0.45 ? 1 : u < 0.8 ? 2 : 3, names = [];   // 짧은 실 45% · 두 수업 35% · 세 수업 20%
    for (let j = 0; j < m; j++) names.push(CLASS_NAMES[Math.floor(rnd() * CLASS_NAMES.length)]);
    const seed = 0x51ed + k * 7919;
    defs.push({ key: "v" + k, t: names.join(" "), seed, c: THREADS[Math.floor(rnd() * THREADS.length)], gap: 2 + Math.floor(rnd() * 10) });
  }
  // 오래된 → 최근 순서. 기본 실은 가장 최근 글 앞에 고르게 끼움(가장 최근 글은 늘 맨 끝 = 맨 위)
  const reals = entries.map((e, i) => ({ key: "e" + i, t: e.t, seed: e.s || e.at, c: colorOf(i), col: cols[i] }));
  const head = reals.slice(0, Math.max(0, N - 1)), tail = reals.slice(Math.max(0, N - 1));
  let di = 0;
  const slots = head.length + 1;
  for (let h = 0; h <= head.length; h++) {
    const want = Math.round(D * (h + 1) / slots);
    while (di < want) list.push(defs[di++]);
    if (h < head.length) list.push(head[h]);
  }
  list.push(...tail);
  // 가로 자리(날실 칸): 남긴 글은 그 시각, 기본 실은 앞 자리에서 gap칸 뒤(남긴 글 사이면 둘의 사이)
  let last = null;
  list.forEach((it, j) => {
    if (it.col != null) { last = it.col; return; }
    let nx = null; for (let q = j + 1; q < list.length; q++) if (list[q].col != null) { nx = list[q].col; break; }
    const base = last == null ? (nx != null ? nx - it.gap * (D + 1) : 0) : last;
    it.col = last = nx != null && last != null ? Math.min(base + it.gap, (base + nx) / 2) : base + it.gap;
  });
  landList.key = key; landList.v = list;
  return list;
}
function gridRowCanvas(F, it) {
  const c0 = F.gRows.get(it.key);
  if (c0) return c0;
  if (F.gRows.size > 300) F.gRows.clear();                                  // 늘 켜 두므로 그려 둔 줄이 쌓이지 않게
  const xs = [], cs = [], js = [];
  let x0 = 0;
  [...it.t].forEach((ch, j) => { if (!isThread(ch)) return; xs.push(r1(x0)); cs.push(ch); js.push(j); x0 += adv(ch, GF); });
  const Z = F.gZ, lk = it.lk || (it.lk = looksFor(it.seed)), W = Math.max(CW, Math.ceil(x0)), axis = CH / 2;
  const cv = document.createElement("canvas"); cv.width = Math.ceil(W * Z); cv.height = Math.ceil(CH * Z);
  const c = cv.getContext("2d");
  c.setTransform(Z, 0, 0, Z, 0, 0);
  c.fillStyle = F.gPaper; c.fillRect(0, 0, W, CH);                          // 씨실 바탕(날실을 덮음)
  // 실(글자 + 위아래 반전본)은 따로 한 장에 불투명하게 그린 뒤 한 번만 흐리게 얹음.
  // 반투명으로 글자와 반전본을 따로 찍으면 둘이 맞붙어 겹치는 가운데 줄만 두 번 칠해져 진한 띠가 생겼음(작가 2026-12-16 "배경의 실 그래픽에서 가운데 부분이 겹치는 문제")
  const tv = document.createElement("canvas"); tv.width = cv.width; tv.height = cv.height;
  const t = tv.getContext("2d");
  t.setTransform(Z, 0, 0, Z, 0, 0);
  t.font = `${GF}px "Geodeup2"`; t.fillStyle = it.c;
  const ys = js.map((j) => r1(hBase(lk[j % lk.length], GF, axis)));
  cs.forEach((ch, j) => t.fillText(ch, xs[j], ys[j]));
  t.save(); t.transform(1, 0, 0, -1, 0, CH); cs.forEach((ch, j) => t.fillText(ch, xs[j], ys[j])); t.restore();
  const h = [...String(it.seed)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = LAND_GR.alpha[0] + (LAND_GR.alpha[1] - LAND_GR.alpha[0]) * ((h % 1000) / 999);   // 실만 흐리게(바탕 칸은 그대로)
  c.drawImage(tv, 0, 0);
  c.globalAlpha = 1;
  F.gRows.set(it.key, cv);
  return cv;
}
function drawCoverGrid(F) {
  const { cv, d, vw, vh } = F, ctx = cv.getContext("2d");
  const R = Math.max(1, Math.round(vh / (LAND_GR.scale * CH))), S = vh / (R * CH), Z = d * S;   // 줄 수 정수 → 위아래 딱 맞게
  const list = landList(R), N = list.length;   // 남긴 글 + 기본 실(오래된 → 최근)
  if (F.gZ !== Z) { F.gZ = Z; F.gRows = new Map(); }
  if (!F.gPaper) F.gPaper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#fafafa";
  const vwP = vw / S;
  if (!F.gRows) F.gRows = new Map();
  ctx.setTransform(Z, 0, 0, Z, 0, 0);
  // 세로실: 영수증 웹 랜딩과 같은 자리·진하기(화면 px로 그림)
  if (!F.rCol && warpLight.complete && warpLight.naturalWidth) {
    const wk = WT * (LAND_GR.warps.k || 1), ww = Math.max(1, Math.round(wk * d)), sg = wk * 132.428 / 24.02, c = document.createElement("canvas");
    c.width = ww; c.height = Math.ceil((vh + sg * 2) * d);
    const cc = c.getContext("2d");
    for (let y = 0; y < c.height; y += sg * d) cc.drawImage(warpLight, 0, y, ww, sg * d);
    F.rCol = c;
  }
  if (F.rCol) {
    const D = LAND_GR.warps, wk = WT * (D.k || 1), gap = Math.max(60, vh * D.gap) * (D.k || 1), n = Math.max(2, Math.round(vw / gap)), fine = vw / n / D.fineDiv;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    for (let k = 0; k * fine <= vw + 1; k++) { ctx.globalAlpha = k % D.fineDiv === 0 ? D.a : D.fineA; ctx.drawImage(F.rCol, Math.round(k * fine - wk / 2), 0, wk, F.rCol.height / d); }
    ctx.globalAlpha = 1;
    ctx.setTransform(Z, 0, 0, Z, 0, 0);
  }
  if (!N) { ctx.setTransform(1, 0, 0, 1, 0, 0); return; }
  const o = F.gO || 0, p = F.gP == null ? 1 : F.gP, q = F.gQ == null ? 1 : F.gQ;   // o = 맨 위 줄의 차례, p = 내려간 정도(0 → 1), q = 맨 위 새 줄이 짜인 정도
  // 차례 g(위로 갈수록 큼) → 글: g = 0이 가장 최근, 1이 가장 오래된 글, 2가 그다음 … (끝없이 돎)
  const mod = (a, n) => ((a % n) + n) % n, entOf = (g) => mod(N - 1 + g, N);
  // 가로 자리 = 화면 가운데 축에 실 가운데를 맞춤(작가 2026-12-16 "랜딩화면의 실이 너무 왼쪽에만 치우쳐서 나와. 중앙을 기준으로 배치되게").
  // 전에는 시간 따라 화면 폭 x0~x1(4~58%)에서 시작해 오른쪽으로 뻗어 왼쪽에 몰렸음. 로고·버튼과 같은 세로 축 → 길고 짧은 실이 좌우 대칭으로 쌓임
  // 가로 자리 = 무작위 + 균형 잡기(작가 2026-12-16 "중앙정렬로 보이면 안돼. 무작위로 하되, 한쪽에만 쏠릴경우, 다음 실은 균형을 이루는 곳에서 나오게").
  // 실을 줄 차례(g)대로 하나씩 놓음. 바로 앞 실들(같이 화면에 있게 될 R−1개)의 무게 중심(실 길이 = 무게)이 화면 가운데에서
  // LAND_GR.bal.tip(화면 폭 비율)보다 쏠려 있으면 → 다음 실은 그 쏠림을 되돌리는 자리 둘레(± bal.near)에, 아니면 → 화면 어디든 고르게 무작위.
  // 이웃 실과 이어질 조건은 없음. 자리는 g마다 한 번 정해 기억(내려가도 그대로)
  const C = vwP / 2, M = vwP * 0.03, B = LAND_GR.bal;
  const hz = (n, s) => { let h = (Math.imul(n | 0, 2654435761) ^ Math.imul(s, 40503)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967295; };
  const wOf = (g) => gridRowCanvas(F, list[entOf(g)]).width / Z;
  const gkey = vwP + "|" + R + "|" + N + "|" + Z + "|" + landList.key;
  if (!F.gX || F.gX.key !== gkey) F.gX = { key: gkey, m: new Map(), lo: null, hi: null };
  const X = F.gX;
  const place = (g) => {
    const w = wOf(g), lo = M, hi = Math.max(M, vwP - M - w);
    let sw = 0, sm = 0;
    for (let j = 1; j < R; j++) { const v = X.m.get(g - j); if (!v) break; sw += v.w; sm += v.w * (v.x + v.w / 2 - C); }
    const lean = sw ? sm / sw : 0;                                           // 앞 실들 무게 중심 − 가운데(px)
    let x;
    if (Math.abs(lean) > vwP * B.tip) {
      const cx = C - (lean * (sw + w)) / w;                                   // 이 자리면 무게 중심이 가운데로 돌아옴
      x = cx - w / 2 + vwP * B.near * (hz(g, 2) * 2 - 1);
    } else x = lo + (hi - lo) * hz(g, 1);
    x = Math.min(Math.max(x, lo), hi);                                       // 화면 안(실이 화면보다 길면 왼쪽 여백부터)
    X.m.set(g, { x, w });
  };
  const xOf = (g) => {
    if (X.lo == null || g < X.lo) { X.m.clear(); X.lo = g - R; X.hi = X.lo - 1; }   // 처음·되감기: R줄 앞부터 다시 쌓음
    while (X.hi < g) place(++X.hi);
    if (X.m.size > 600) for (const k of X.m.keys()) { if (k < X.hi - R * 3) X.m.delete(k); else break; }   // 늘 켜 두므로 지난 자리는 버림
    return Math.round(Math.round(X.m.get(g).x / CW) * CW * Z) / Z;           // 글자 칸에 맞춤
  };
  const RR = p < 1 ? R + 1 : R, dy = -CH * (1 - p);
  for (let r = 0; r < RR; r++) {
    if (r === 0 && (p < 1 || q <= 0)) continue;
    const g = o - r, i = entOf(g), rc = gridRowCanvas(F, list[i]), w = rc.width / Z, x = xOf(g), y = r * CH + dy;
    if (r === 0 && q < 1) { const sw = Math.max(0, Math.round((w * q) / CW) * CW); if (sw > 0) { ctx.drawImage(rc, 0, 0, sw * Z, rc.height, x, y, sw, CH);} continue; }
    ctx.drawImage(rc, x, y, w, rc.height / Z);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function drawCoverFrame() {
  const F = cover.flow, { cv, d, vw, vh, geo } = F, ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  if (LV.g) return drawCoverGrid(F);
  if (LV.m || LV.p) { if (!F.seq.length && !LV.w) { if (F.warps) ctx.drawImage(F.warps, 0, 0); return; } return drawCoverMound(F); }
  const tap = COVER.layout === "tap" && F.cols && F.seq.length;   // "row" = 식서~식서 한 올(앞 판)
  if (F.warps && !tap) ctx.drawImage(F.warps, 0, 0);
  if (!F.seq.length) return;
  if (tap) {
    // 가로실을 먼저 그리고 → 로고·버튼 글자 외곽(+여백) 모양대로 지우고 → 세로실을 그 뒤에 깔아요(세로실은 비킨 자리에서도 보임).
    // 상자로 가리던 것(coverHole)은 쓰지 않음(작가 2026-12-14 "박스로 안하고, 글자 외곽+ 여백 조금만 줘서 실이 안보이게" → 방명록에도)
    const K = COVER.glass ? null : coverKnock(F);   // 유리(style.css .cvGlass)를 쓰면 비킴 없음
    ctx.save(); drawCoverTap(); ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    if (K) { ctx.globalCompositeOperation = "destination-out"; ctx.drawImage(K, 0, 0); }
    if (F.warps) { ctx.globalCompositeOperation = "destination-over"; ctx.drawImage(F.warps, 0, 0); }
    ctx.globalCompositeOperation = "source-over";
    return;
  }
  const { g, pitch, xL, xR, rm, Lrow, span, L, y0 } = geo, ext = F.ext, t = F.t;
  // COVER.move: "down" = 길과 실이 함께 아래로 내려감(작가 2026-12-14 "실을 이번에는 그냥 아래로 내려보자"), "pull" = 길은 제자리, 실만 길을 따라 끌려감
  const down = COVER.move === "down", V = down ? F.y : 0, shift = down ? -1e-3 : F.y;   // down: 올 k = 사람 하나(맨 위가 최근, 위에서 새 올이 내려옴)
  const k0 = Math.floor((-pitch - ext - y0 - V) / pitch) - 1, k1 = Math.ceil((vh + ext - y0 - V) / pitch);
  // 길 위 자리 s → 그 자리를 지나는 실: c = shift − s, 사람 p = floor(c / L), 그 사람 띠 안 자리 x = s − shift + (p + 1)L
  const pieces = (s0, s1, fn) => {                         // [s0, s1)을 사람 경계에서 나눔
    let s = s0;
    while (s < s1 - 1e-6) {
      const p = Math.floor((shift - s) / L);
      let e = Math.min(s1, shift - p * L);               // 이 사람 몫이 끝나는 자리(그 뒤는 앞 사람)
      if (e - s < 1e-6) e = Math.min(s1, s + 1e-3);
      fn(p, s, e, s - shift + (p + 1) * L);
      s = e;
    }
  };
  ctx.globalAlpha = COVER.weftA; ctx.lineCap = "butt"; ctx.lineWidth = t;
  for (let r = k0; r <= k1; r++) {
    const y = y0 + r * pitch + V, sr = r * (Lrow + span), right = (((r % 2) + 2) % 2) === 0;
    if (y - ext > vh || y + pitch + ext < 0) continue;
    // 곧은 올
    pieces(sr, sr + Lrow, (p, s, e, xr0) => {
      const rb = ribbonOf(p), w = e - s, dx = s - sr;
      ctx.setTransform(right ? d : -d, 0, 0, d, (right ? xL + dx : xR - dx) * d, (y - ext) * d);
      ctx.drawImage(rb.cv, Math.max(0, xr0 * d), 0, Math.min(w * d, rb.cv.width - xr0 * d), rb.cv.height, 0, 0, w, ext * 2);
    });
    // 꺾임: 이 올 끝 쪽 식서에서 아래 올로(가닥마다 동심 반원)
    if (y > vh) continue;
    const sa = sr + Lrow, cx = right ? xR : xL, cy = y + pitch / 2;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    pieces(sa, sa + span, (p, s, e, xr0) => {
      const rb = ribbonOf(p), xr1 = xr0 + (e - s);
      ctx.strokeStyle = rb.color;
      for (const { x, P } of rb.glyphs) {
        if (x > xr1 || x + P.a * g < xr0) continue;
        P.rows.forEach((runs, j) => {
          for (const [u0, u1] of runs) {
            const a0 = Math.max(xr0, x + u0 * g), a1 = Math.min(xr1, x + u1 * g);
            if (a1 <= a0) continue;
            const f0 = (s + a0 - xr0 - sa) / rm, f1 = (s + a1 - xr0 - sa) / rm;   // 꺾임 시작(위 올 끝)에서 잰 각도
            for (const sg of [1, -1]) {
              const rr = rm - sg * F.offs[j];
              if (rr <= t) continue;
              ctx.beginPath();
              if (right) ctx.arc(cx, cy, rr, -Math.PI / 2 + f0, -Math.PI / 2 + f1, false); else ctx.arc(cx, cy, rr, -Math.PI / 2 - f0, -Math.PI / 2 - f1, true);
              ctx.stroke();
            }
          }
        });
      }
    });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
}
// 박자(작가 2026-12-14 "흐름 박자도 적용하고"): 웹 전체 박자(BEAT.hold마다 순간이동)로 COVER.steps번 당기고 COVER.rest초 멈춤 = 실을 손으로 몇 번 당기고 쉬듯
function coverLoop(t) {
  const F = cover.flow;
  if (!F || !cover.on) { if (F) F.raf = 0; return; }
  const dt = F.t0 != null ? Math.min(0.1, (t - F.t0) / 1000) : 0;
  F.T += dt;
  F.t0 = t;
  if (LV.g) {                                               // g: 쉼 → 한 줄 내려감 → 맨 위에 다음 글이 짜임 → 되풀이(글을 안 써도 남긴 글이 끝없이 위로 쌓임)
    const hold = BEAT.hold, restB = Math.max(1, Math.round(LAND_GR.rest / hold)), nd = LAND_GR.down, nw = LAND_GR.weave, cyc = restB + nd + nw;
    gLoop.T += dt;
    const k = Math.floor(gLoop.T / hold), c = Math.floor(k / cyc), kk = k % cyc;
    let O, P, Q;
    if (kk < restB) { O = c + gLoop.base; P = 1; Q = 1; }
    else { O = c + 1 + gLoop.base; const m = kk - restB; P = Math.min(1, (m + 1) / nd); Q = m < nd ? 0 : Math.min(1, (m - nd + 1) / nw); }
    if (O !== F.gO || P !== F.gP || Q !== F.gQ) { F.gO = O; F.gP = P; F.gQ = Q; F.dirty = true; }
    if (F.dirty) { F.dirty = false; drawCoverFrame(); }
    F.raf = requestAnimationFrame(coverLoop);
    return;
  }
  if (LV.m || LV.p) {                                      // m·p: 박자(BEAT.hold)마다 한 번에 나아감, 다 차면 다시 그리지 않음
    if (!F.mFull || LV.p) F.mT = (F.mT || 0) + dt;
    if (LV.p && F.mFull) {                                  // p: 다 차면 hold초 → 박자마다 글자 한 칸씩 내려감 → 화면 밖으로 나가면 다음 사람들로 처음부터
      const T1 = F.mound.T / F.mound.v, k2 = Math.floor((F.mT - T1 - LAND_P.hold) / BEAT.hold);
      const drop = k2 >= 0 ? (k2 + 1) * F.geo.g : null;
      if (drop !== F.mDrop) { F.mDrop = drop; F.dirty = true; }
      if (drop != null && drop > F.vh) { F.mCycle = (F.mCycle || 0) + 1; F.mPos = (F.mPos || 0) + (F.mound.used || 0); F.mound = null; F.mDrop = null; F.mT = 0; F.mFull = false; F.dirty = true; }
    }
    const k = Math.floor((F.mT || 0) / BEAT.hold);
    if (k !== F.mK || F.dirty) { F.mK = k; F.dirty = false; const keep = F.mT; F.mT = k * BEAT.hold; drawCoverFrame(); F.mT = keep; }
    F.raf = requestAnimationFrame(coverLoop);
    return;
  }
  const hold = BEAT.hold, cyc = COVER.steps * hold + COVER.rest, m = Math.floor(F.T / cyc), r = F.T - m * cyc;
  const y = LV.a || LV.c ? 0 : (m * COVER.steps + Math.min(COVER.steps, Math.floor(r / hold) + 1)) * F.geo.pitch / COVER.steps;   // a·c: 천은 제자리
  if (LV.c && F.seq.length) {                              // c: 한 사람 실이 박자마다 글자 LAND_C.step배씩 짜임 → 다 짜이면 쉼 → 다음 사람
    const L2 = F.live;
    if (!L2 || (L2.end != null && F.T - L2.end >= LAND_C.rest)) {
      const cs = (F.cand || []).filter((c) => !L2 || c.key !== L2.key);
      if (cs.length) {
        const top = LV.a ? Math.min(...cs.map((c) => c.r)) : null;   // a와 같이면 천 맨 위(가장 최근에 짜인 자리) 실부터
        const pool = top != null ? cs.filter((c) => c.r <= top + 1) : cs;
        F.liveN = (F.liveN || 0) + 1;
        F.live = { key: pool[(F.liveN * 7) % pool.length].key, lim: 0, t: F.T, end: null, total: Infinity };
        F.dirty = true;
      }
    } else if (L2.end == null) {
      const k = Math.floor((F.T - L2.t) / hold), lim = k * F.geo.g * LAND_C.step;
      if (lim !== L2.lim) { L2.lim = lim; F.dirty = true; }
      if (lim >= L2.total) { L2.lim = Infinity; L2.end = F.T; F.dirty = true; }
    }
  }
  if (y !== F.y || F.dirty) { F.y = y; F.dirty = false; drawCoverFrame(); }   // 멈춘 동안은 다시 그리지 않음
  F.raf = requestAnimationFrame(coverLoop);
}
function buildCover() {
  if (!GF) return;                                          // layout() 전에 그림이 먼저 읽히면 크기가 아직 없음(시작 때 다시 그림)
  const vw = innerWidth, vh = innerHeight, d = DPR(), rs = document.documentElement.style;
  // 한 사람 = 한 올. 오래된 글이 아래, 위로 갈수록 최근, 가장 최근 다음엔 다시 가장 오래된 글 → 끝없이 아래로 흐름(빈 날실·다 차면 멈춤은 없어짐)
  const geo = coverGeo(), seq = [];
  entries.forEach((_, i) => { if (threadOf(i).cs.length) seq.push(i); });
  const cv = cover.cv;
  cv.width = Math.ceil(vw * d); cv.height = Math.ceil(vh * d); cv.style.width = vw + "px"; cv.style.height = vh + "px";
  // 세로실(움직이지 않음, 작가 2026-12-14 "수직 실은 움직이면 안돼. 양옆만 수직실 진하게하고, 중간중간에는 연한 수직실을 추가해보자"):
  // 양옆 식서 = 진한 5번 실(warp05c), 그 사이 = 연한 5번 실 원본(warp05, GRID 배경 날실과 같은 실)을 고르게. 화면 한 장에 한 번 그려 두고 매 장면 밑에 깔기
  let warps = null;
  if (selvImg.complete && selvImg.naturalWidth && warpLight.complete && warpLight.naturalWidth) {
    warps = document.createElement("canvas"); warps.width = cv.width; warps.height = cv.height;
    const wc = warps.getContext("2d"), ww = Math.max(1, Math.round(WT * d)), seg = WT * d * 132.428 / 24.02;
    // 실 한 가닥(화면 높이)을 SVG에서 한 번만 그려 두고 자리마다 그 그림을 찍음 — 전에는 가닥마다 SVG 조각을 수천 번 그려서
    // [ 처음으로 ] 때 GPU가 1초 넘게 멈췄음(작가 2026-12-15 "처음으로 버튼 클릭하면 바로 랜딩으로 이동안하고, 지연이 있어")
    const colOf = new Map(), column = (img) => {
      let c = colOf.get(img);
      if (!c) { c = document.createElement("canvas"); c.width = ww; c.height = warps.height; const cc = c.getContext("2d"); for (let y = 0; y < c.height; y += seg) cc.drawImage(img, 0, y, ww, seg); colOf.set(img, c); }
      return c;
    };
    const line = (img, x, a) => { wc.globalAlpha = a; wc.drawImage(column(img), Math.round(x * d - ww / 2), 0); };
    const n = Math.max(1, Math.round((geo.sR - geo.sL) / (RX * COVER.warpGap)));
    // 아주 흐린 세로실을 화면 전체에(작가 2026-12-14 "랜딩의 세로선을 전부 추가하되, 거의 안보일정도로 흐리게"): 연한 실 사이를 sub칸으로 나누고 식서 바깥도 같은 간격으로 화면 끝까지
    const step = (geo.sR - geo.sL) / n, sub = Math.max(1, Math.round(step / (geo.g * COVER.fineGap))), fs = step / sub;
    for (let x = geo.sL - fs * Math.floor(geo.sL / fs); x <= vw; x += fs) {
      const q = Math.round((x - geo.sL) / fs);
      if (x > geo.sL - 1 && x < geo.sR + 1 && q % sub === 0) continue;   // 연한 실·식서 자리는 건너뜀
      line(warpLight, x, COVER.fineA);
    }
    for (let k = 1; k < n; k++) line(warpLight, geo.sL + ((geo.sR - geo.sL) * k) / n, COVER.warpA);
    for (const x of [geo.sL, geo.sR]) line(selvImg, x, 1);
  }
  // 큰 로고 + 작은 '방명록'(바탕색 라벨): 늘 화면 가운데(작가 2026-12-14 "로고와 방명록은 중앙정렬")
  // 큰 로고 + [ 방명록 남기기 ](작가 2026-12-14 "방명록 임을 드러낼 다른 방법 없나? 로고와 충돌해" → '버튼 문구로'). 로고 폭 = 상자 높이 × 7.12, 화면 폭 50% 안
  // 로고 칸·버튼 칸 = 올 간격(pitch)의 정수배, 칸 위아래 = 올 사이 가운데(작가 2026-12-14 "실이 이동하는 단위와 크기가 안맞아서 실이 중간에 끊기는 경우가 있어. 로고와 버튼 비율은 유지한채로 크기를 키워서 그 비율을 맞추자")
  // 로고 칸 n1올: 로고 높이 = n1·P − 둘레 2p(전 크기 이상으로 키움) · 버튼 글자 = 로고 × 0.3 그대로 · 버튼 칸 n2올 · 둘 사이 = 남는 만큼
  const P = geo.pitch, pd = geo.g * COVER.hole, cl0 = Math.min(vh * 0.127, vw * 0.6 / 7.12), n1 = Math.max(1, Math.ceil((cl0 + 2 * pd) / P));
  const cl = Math.round(cl0), cvb = Math.max(FS, Math.round(cl * 0.32))   /* (작가 2026-12-15 "이전거와 중간정도 두께와 크기": 8.5% → 14% → 중간 12.7%(1080 약 137px), 버튼 0.3 → 0.34 → 0.32, Bold → SemiBold, 괄호 × 0.06 → 0.05, 실 × 0.025 → 0.017) — 로고는 올 간격 정수배로 키우지 않고 그 값 그대로(글자 외곽 비킴이라 칸 맞춤이 필요 없음) */
  const cp = Math.round(cl * 0.45);
  rs.setProperty("--cvl", cl + "px"); rs.setProperty("--cvp", cp + "px"); rs.setProperty("--cvb", cvb + "px");
  const btn = cover.el.querySelector(".cvGo button"), bh = (btn && btn.offsetHeight) || cvb * 1.8, n2 = Math.max(1, Math.ceil((bh + 2 * pd) / P));
  const y0g = geo.y0 + P / 2, top = y0g + Math.round((vh / 2 - (n1 + n2) * P / 2 - y0g) / P) * P;   // 쉴 때 올 사이 가운데 줄 중 화면 가운데에 가장 가까운 자리
  const cg = Math.round(cl * 0.37);   // 로고와 버튼 사이 = 로고 × 0.37(1080 약 51px, 이전 55·직전 46의 중간, 영수증 웹과 같음)
  rs.setProperty("--cvg", cg + "px"); rs.setProperty("--cvy", (top + (n1 + n2) * P / 2) + "px");   // 라벨 가운데 = 올 사이 칸 묶음 가운데
  const old = cover.flow;
  if (old && old.seq) {                                     // 새로 남긴 글: 다음에 위에서 들어올 묶음부터 그 글로(tapWho)
    const had = new Set(old.seq), add = seq.filter((i) => !had.has(i));
    if (add.length) { tapState.fresh.push(...add); tapState.purge = true; }
  }
  const offs = PLY_ROWS.map((cy) => (ASC + cy) * geo.g);
  const ext0 = offs[offs.length - 1] + geo.g * 0.1, cols = tapLayout(geo, ext0, 7919);   // 무늬 배치는 글 수와 상관없이 고정(작가 2026-12-16: 새 글이 들어와도 천은 그대로 흐르고 새 글만 위에서 더해짐)
  cover.key = coverKey();
  // a: 천이 아래에서부터 차오름. fell = 짜인 천의 맨 위 올 번호(그 위 올은 그리지 않음)
  let fell;
  if (LV.a) {
    const rBot = Math.floor((vh - geo.y0) / geo.pitch), cap = Math.max(1, Math.floor(vh / geo.pitch) - LAND_A.top), n = seq.length;
    const nR = n ? Math.max(1, Math.round(cap * (1 - Math.exp(-n / LAND_A.n0)))) : 0;
    fell = rBot - nR + 1;
  }
  cover.flow = { cv, d, vw, vh, geo, seq, warps, offs, cols, ext: ext0, t: Math.max(1, geo.g * COVER.ply), cache: new Map(), holeY: { t: top, m: top + n1 * P, b: top + (n1 + n2) * P }, y: old ? old.y : 0, T: old ? old.T : 0, dirty: true, t0: null, raf: old ? old.raf : 0, fell, live: null, liveN: old ? old.liveN : 0 };
  drawCoverFrame();
  if (cover.on && !cover.flow.raf) cover.flow.raf = requestAnimationFrame(coverLoop);
}
// 랜딩 그림이 달라지는 조건(화면 크기·해상도·글 수·세로실 그림 준비). 같으면 [ 처음으로 ] 때 다시 그리지 않고 그대로 씀
const coverKey = () => [innerWidth, innerHeight, DPR(), GF, entries.length, selvImg.complete && selvImg.naturalWidth, warpLight.complete && warpLight.naturalWidth].join("|");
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
  if (!cover.flow || cover.key !== coverKey()) buildCover();
  else cover.flow.dirty = true;
  if (LV.m || LV.p) moundReset(cover.flow);                       // m: 랜딩이 뜰 때마다 빈 화면에서 다시 짬
  if (LV.g) {                                                       // g: 글 수가 바뀌었으면 처음부터. 새 글이 생겼으면 그 글이 맨 먼저 짜임
    const N = entries.length;
    if (gLoop.n !== N) { gLoop.base = gLoop.n != null && N > gLoop.n ? -1 : 0; gLoop.T = 0; gLoop.n = N; }
  }
  cover.on = true;
  if (cover.flow && !cover.flow.raf) { cover.flow.t0 = null; cover.flow.raf = requestAnimationFrame(coverLoop); }   // 흐름 다시
  cover.el.classList.add("on");
  fills();                                              // 숨어 있던 동안(창 크기 바뀜) [ 시작하기 ] 채움을 못 쟀을 수 있어 다시
  if (!animate) { cover.el.style.clipPath = ""; return; }
  cover.el.style.clipPath = "polygon(0 0, 0 0, 0 0)";
  cover.tw = weaveClip(cover.el, VIEWIN, false, () => { cover.tw = null; cover.el.style.clipPath = ""; });
}

/* ---------- 시각 ---------- */
function tick() {
  const d = new Date(); $("clock").textContent = `${stamp(d.getTime())}:${pad2(d.getSeconds())}`;
}

/* ---------- 버튼 호버(메뉴 버튼): 버튼 바탕에 실이 아래 올부터 한 올씩, 좌우 번갈아 짜여 채워짐 ---------- */
// 올마다 실 색 띠 + 그 안에 바탕색 글자(채워진 만큼만 글자가 뒤집혀 보임). 벗어나면 위 올부터 풀림.
// 버튼 채움의 박자(던지고 멈추기): 올 k가 0.035초 간격으로 출발해 0.12초에 지나가는 흐름을, 시계째 BEAT로 던지고 멈춤.
// 올마다 CSS linear() 곡선(같은 길이, 멈춤이 모든 올에서 같은 때) — 짜임 = 아래 올부터(--ei), 풀림 = 위 올부터(--eo)
const LINEAR_OK = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 0.5 40%, 1)");
function fillTiming(n, k, j) {
  if (!LINEAR_OK) return `--in:${k * 35}ms;--out:${j * 35}ms`;
  const gap = 0.035, sweep = 0.12, T = (n - 1) * gap + sweep, nb = beats(T), D = nb * (BEAT.move + BEAT.hold) - BEAT.hold, E = throwEase(nb);
  const curve = (order) => {
    const pts = [];
    for (let q = 0; q <= 60; q++) {
      const u = q / 60, v = clamp((T * E(u) - order * gap) / sweep, 0, 1);
      pts.push(`${+v.toFixed(3)} ${+(u * 100).toFixed(2)}%`);
    }
    return `linear(${pts.join(",")})`;
  };
  return `--d:${Math.round(D * 1000)}ms;--ei:${curve(k)};--eo:${curve(j)}`;
}
// 틀(위아래 괄호) 안을 채움(작가 2026-12-14 "호버시에 … 실이 차게 할거야. 양옆이나 위아래 여백 없이" → 위아래 괄호 '틀 안을 씨실로 채움'):
// 가로 = 버튼 폭 전체(괄호 끝에서 끝), 세로 = 위 괄호 선 바로 아래 ~ 아래 괄호 선 바로 위. 꺾인 끝은 채움 아래로 덮임
// ---------- 버튼 실 (작가 2026-12-14 "버튼 내부 글자와 대괄호까지를 로고에서처럼 실로 전부 연결 … 획의 끝과 끝을 연결") ----------
// 로고 '거듭²나( ╱ )'처럼: 아래 괄호 왼쪽 끝 → 첫 자모의 처음, 그 자모의 끝 → 다음 자모의 처음 … 마지막 자모의 끝 → 위 괄호 오른쪽 끝.
const BTHR = { k: 160 };                          // 글자를 재는 크기(px)
const strokeMemo = new Map();
document.fonts.addEventListener("loadingdone", () => strokeMemo.clear());   // 글꼴이 새로 불러와지면 다시 잼
// 잇는 실(작가 2026-12-15 "글씨 쓰는 순서대로, 이전획의 마지막과 이후획의 처음을 이으라니까" → "한 자음 모음 내에서는 잇는 선은 표기하지 않아. 최소 단위는 자음모음 한개야"
// → "처음과 끝은 위아래 대괄호야. 잇는 선이 글자 외곽 밖으로 삐져나오지 않게 해"):
// 글자를 자모(첫소리·가운뎃소리·받침)로 나누고, 자모마다 손글씨 필순 표(C·V)로 첫 획의 처음·마지막 획의 끝을 그 글자 잉크에서 찾음(로마자는 글자 하나가 한 단위).
// → strokesOf(ch).list = 쓰는 순서대로 자모마다 [{ s:[x,y], e:[x,y] }] (단위 em, 원점 = 글자 왼쪽·기준선). 실은 앞 자모의 e → 다음 자모의 s, 자모 안에는 실 없음.
const PEN = (() => {
  const E = (P, f) => P.reduce((m, p) => f(p) < f(m) ? p : m);
  const top = (P) => E(P, p => p[1] * 1e4 + p[0]), topR = (P) => E(P, p => p[1] * 1e4 - p[0]);
  const bot = (P) => E(P, p => -p[1] * 1e4 + p[0]), botR = (P) => E(P, p => -p[1] * 1e4 - p[0]);
  const lft = (P) => E(P, p => p[0] * 1e4 + p[1]), lftB = (P) => E(P, p => p[0] * 1e4 - p[1]);
  const rgt = (P) => E(P, p => -p[0] * 1e4 + p[1]), rgtB = (P) => E(P, p => -p[0] * 1e4 - p[1]);
  const TL = (P) => E(P, p => p[0] + p[1]), TR = (P) => E(P, p => p[1] - p[0]), BL = (P) => E(P, p => p[0] - p[1]), BR = (P) => E(P, p => -p[0] - p[1]);
  const box = (P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; P.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); return { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; };
  const band = (P, f0, f1, ax = 1) => { const b = box(P), lo = ax ? b.y0 + b.h * f0 : b.x0 + b.w * f0, hi = ax ? b.y0 + b.h * f1 : b.x0 + b.w * f1; const Q = P.filter(p => p[ax] >= lo && p[ax] <= hi); return Q.length ? Q : P; };
  // 가로줄(가로획)이 지나는 높이: 띠 안에서 가로로 가장 넓게 찬 줄
  const barY = (P, f0, f1) => { const b = box(P), cnt = new Map(); P.forEach(([x, y]) => { if (y >= b.y0 + b.h * f0 && y <= b.y0 + b.h * f1) cnt.set(y, (cnt.get(y) || 0) + 1); }); let by = b.cy, bc = -1; cnt.forEach((c, y) => { if (c > bc) { bc = c; by = y; } }); return by; };
  const row = (P, y, t = 2) => { const Q = P.filter(p => Math.abs(p[1] - y) <= t); return Q.length ? Q : P; };
  const col = (P, x, t = 2) => { const Q = P.filter(p => Math.abs(p[0] - x) <= t); return Q.length ? Q : P; };
  // 세로 기둥이 지나는 x: 띠 안에서 세로로 가장 길게 찬 열
  const stemX = (P, f0 = 0, f1 = 1) => { const b = box(P), cnt = new Map(); P.forEach(([x]) => { if (x >= b.x0 + b.w * f0 && x <= b.x0 + b.w * f1) cnt.set(x, (cnt.get(x) || 0) + 1); }); let bx = b.cx, bc = -1; cnt.forEach((c, x) => { if (c > bc || (c === bc && x > bx)) { bc = c; bx = x; } }); return bx; };
  const halves = (P) => { const b = box(P), cols = new Map(); P.forEach(([x]) => cols.set(x, 1)); let gx = b.cx, gl = 0, run = 0, st = 0; for (let x = b.x0; x <= b.x1; x++) { if (!cols.has(x)) { if (!run) st = x; run++; if (run > gl) { gl = run; gx = st + run / 2; } } else run = 0; } return [P.filter(p => p[0] < gx), P.filter(p => p[0] >= gx)]; };
  const comps = (P) => { const S = new Map(P.map(p => [p[0] + "," + p[1], p])), seen = new Set(), out = []; P.forEach(p => { const k0 = p[0] + "," + p[1]; if (seen.has(k0)) return; const q = [p], cp = []; seen.add(k0); while (q.length) { const o = q.pop(), [x, y] = o; cp.push(o); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const kk = (x + dx) + "," + (y + dy); if (S.has(kk) && !seen.has(kk)) { seen.add(kk); q.push(S.get(kk)); } } } if (cp.length > 6) out.push(cp); }); return out.sort((a, b) => box(a).y0 - box(b).y0); };
  // 획 끝 p에서 그 둘레(반지름 r) 잉크의 가운데로 옮김 = 획 안쪽
  // 실 끝 = 획 끝 둘레(글자 0.1배 안)에서 획 한가운데(윤곽에서 가장 먼 점)로, 같으면 획 끝에 가까운 쪽 → 실 끝이 획 안에 숨음
  const inkSet = new WeakMap(), setOf = (Q) => { let s = inkSet.get(Q); if (!s) { s = new Set(Q.map(([x, y]) => x * 4096 + y)); inkSet.set(Q, s); } return s; };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
  const inw = (p, Q) => {
    const S = setOf(Q), r = BTHR.k * .1, has = (x, y) => S.has(Math.round(x) * 4096 + Math.round(y));
    const depth = (q) => { for (let t = 1; t < 24; t++) for (const [dx, dy] of DIRS) if (!has(q[0] + dx * t, q[1] + dy * t)) return t; return 24; };
    let best = p, bs = -1e9;
    for (const q of Q) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > r) continue; const s = depth(q) - d * .15; if (s > bs) { bs = s; best = q; } }
    return best;
  };
  const ring = (P) => { const b = box(P); const t = E(P, p => p[1] * 1e4 + Math.abs(p[0] - b.cx)); return [[t, t]]; };

  // 닿소리(첫소리·받침): 손글씨 필순
  const C = {
    "ㄱ": (P) => [[lft(band(P, 0, .25)), botR(P)]],   // 윗가로 왼쪽 끝 → 아래로 내린 끝
    "ㄴ": (P) => [[top(P), rgtB(P)]],
    "ㄷ": (P) => { const tb = band(P, 0, .3); return [[TL(P), rgt(tb)], [TL(P), rgtB(P)]]; },
    "ㄹ": (P) => { const y = barY(P, .3, .7), m = row(P, y); return [[TL(P), [rgt(m)[0], y]], [[lft(m)[0], y], [rgt(m)[0], y]], [[lft(m)[0], y], rgtB(P)]]; },
    "ㅁ": (P) => [[TL(P), BL(P)], [TL(P), BR(P)], [BL(P), BR(P)]],
    "ㅂ": (P) => { const [a, b] = halves(band(P, 0, .35)), y = barY(P, .3, .75), m = row(P, y); return [[top(a), BL(P)], [topR(b), BR(P)], [[lft(m)[0], y], [rgt(m)[0], y]], [BL(P), BR(P)]]; },
    "ㅅ": (P) => { const b = box(P), m = row(P, Math.round(b.y0 + b.h * .45)); return [[top(P), BL(P)], [[(lft(m)[0] + rgt(m)[0]) / 2, m[0][1]], BR(P)]]; },
    "ㅇ": ring,
    "ㅈ": (P) => { const tb = band(P, 0, .25), b = box(P), m = row(P, Math.round(b.y0 + b.h * .6)); return [[lft(tb), rgt(tb)], [[box(tb).cx, box(tb).y1], BL(P)], [[(lft(m)[0] + rgt(m)[0]) / 2, m[0][1]], BR(P)]]; },
    "ㅊ": (P) => { const cs = comps(P), d = cs[0], rest = P.filter(p => !d.includes(p)); return [[lft(d), rgt(d)], ...C["ㅈ"](rest.length ? rest : P)]; },
    "ㅋ": (P) => { const y = barY(P, .35, .7), m = row(P, y); return [[lft(P), botR(P)], [[lft(m)[0], y], [rgt(m)[0], y]]]; },
    "ㅌ": (P) => { const tb = band(P, 0, .3), y = barY(P, .3, .7), m = row(P, y); return [[lft(tb), rgt(tb)], [[lft(m)[0], y], [rgt(m)[0], y]], [TL(P), rgtB(P)]]; },
    "ㅍ": (P) => { const tb = band(P, 0, .3), bb = band(P, .7, 1), [a, b] = halves(band(P, .3, .7)); return [[lft(tb), rgt(tb)], [top(a), bot(a)], [top(b), bot(b)], [lft(bb), rgt(bb)]]; },
    "ㅎ": (P) => { const cs = comps(P), t = cs[0], bt = box(t), o = cs[cs.length - 1], bo = box(o); return [bt.w >= bt.h ? [lft(t), rgt(t)] : [top(t), bot(t)], [E(o, p => p[1] * 1e4 + Math.abs(p[0] - bo.cx)), E(o, p => p[1] * 1e4 + Math.abs(p[0] - bo.cx))]]; },   // 꼭지 → … → 고리(위에서 시작해 위에서 끝남)
  };
  const dbl = (f) => (P) => { const [a, b] = halves(P); return [...f(a), ...f(b)]; };
  C["ㄲ"] = dbl(C["ㄱ"]); C["ㄸ"] = dbl(C["ㄷ"]); C["ㅃ"] = dbl(C["ㅂ"]); C["ㅆ"] = dbl(C["ㅅ"]); C["ㅉ"] = dbl(C["ㅈ"]);

  // 홀소리
  const V = {
    "ㅣ": (P) => [[top(P), bot(P)]],
    "ㅏ": (P) => { const x = stemX(P), r = rgt(P); return [[top(P), bot(P)], [[x, r[1]], r]]; },
    "ㅑ": (P) => { const x = stemX(P), b = box(P), r1 = rgt(P.filter(p => p[1] < b.cy)), r2 = rgt(P.filter(p => p[1] >= b.cy)); return [[top(P), bot(P)], [[x, r1[1]], r1], [[x, r2[1]], r2]]; },
    "ㅓ": (P) => { const x = stemX(P), l = lft(P); return [[l, [x, l[1]]], [top(P), bot(P)]]; },
    "ㅕ": (P) => { const x = stemX(P), b = box(P), l1 = lft(P.filter(p => p[1] < b.cy)), l2 = lft(P.filter(p => p[1] >= b.cy)); return [[l1, [x, l1[1]]], [l2, [x, l2[1]]], [top(P), bot(P)]]; },
    // 짧은 세로획이 위 닿소리에 붙어 떨어져 나갔으면(로·료·완) 가로획 위 그 자리(ㅗ = 가운데, ㅛ = 1/3·2/3)에서 시작
    "ㅗ": (P) => { const b = box(P), y = barY(P, .5, 1), t = b.h > BTHR.k * .16 ? top(P) : [b.cx, b.y0]; return [[t, [t[0], y]], [lft(P), rgt(P)]]; },
    "ㅛ": (P) => { const b = box(P), y = barY(P, .5, 1), [a, c] = halves(band(P, 0, .5)), s1 = b.h > BTHR.k * .16 ? top(a) : [b.x0 + b.w / 3, b.y0], s2 = b.h > BTHR.k * .16 ? top(c) : [b.x0 + b.w * 2 / 3, b.y0]; return [[s1, [s1[0], y]], [s2, [s2[0], y]], [lft(P), rgt(P)]]; },
    "ㅜ": (P) => { const y = barY(P, 0, .5), b = bot(P); return [[lft(P), rgt(P)], [[b[0], y], b]]; },
    "ㅠ": (P) => { const y = barY(P, 0, .5), [a, b] = halves(band(P, .5, 1)); return [[lft(P), rgt(P)], [[bot(a)[0], y], bot(a)], [[bot(b)[0], y], bot(b)]]; },
    "ㅡ": (P) => [[lft(P), rgt(P)]],
    "ㅐ": (P) => { const [a, b] = halves(P); return [...V["ㅏ"](a), ...V["ㅣ"](b)]; },
    "ㅔ": (P) => { const [a, b] = halves(P); return [...V["ㅓ"](a), ...V["ㅣ"](b)]; },
    "ㅒ": (P) => { const [a, b] = halves(P); return [...V["ㅑ"](a), ...V["ㅣ"](b)]; },
    "ㅖ": (P) => { const [a, b] = halves(P); return [...V["ㅕ"](a), ...V["ㅣ"](b)]; },
  };
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ", JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
  const JONG = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
  const MIX = { "ㅘ": ["ㅗ", "ㅏ"], "ㅙ": ["ㅗ", "ㅐ"], "ㅚ": ["ㅗ", "ㅣ"], "ㅝ": ["ㅜ", "ㅓ"], "ㅞ": ["ㅜ", "ㅔ"], "ㅟ": ["ㅜ", "ㅣ"], "ㅢ": ["ㅡ", "ㅣ"] };

  // 나눌 자리: 띠(f0~f1) 안에서 잉크가 가장 적은 줄(같으면 ax=1: 아래쪽 / ax=0: 오른쪽)
  const cut = (P, ax, f0, f1) => { const b = box(P), lo = ax ? b.y0 + b.h * f0 : b.x0 + b.w * f0, hi = ax ? b.y0 + b.h * f1 : b.x0 + b.w * f1, cnt = new Map(); P.forEach(p => cnt.set(p[ax], (cnt.get(p[ax]) || 0) + 1)); let bv = lo, bc = 1e9; for (let v = Math.round(lo); v <= hi; v++) { const c = cnt.get(v) || 0; if (c <= bc) { bc = c; bv = v; } } return bv; };
  // 받침이 있으면 맨 아래 비어 있는 줄 아래
  const lowGap = (P) => { const b = box(P), rows = new Set(P.map(p => p[1])); for (let y = b.y1 - Math.round(b.h * .12); y > b.y0 + b.h * .35; y--) if (!rows.has(y)) return y; return cut(P, 1, .4, .85); };
  // 가운뎃소리 기둥 왼쪽에 비어 있는 열(오른쪽부터)
  const rightGap = (P) => { const b = box(P), cols = new Set(P.map(p => p[0])); for (let x = b.x1 - Math.round(b.w * .1); x > b.x0 + b.w * .3; x--) if (!cols.has(x)) return x; return cut(P, 0, .35, .85); };
  const topGap = (P) => { const b = box(P), rows = new Set(P.map(p => p[1])); for (let y = b.y1 - Math.round(b.h * .1); y > b.y0 + b.h * .25; y--) if (!rows.has(y)) return y; return cut(P, 1, .3, .85); };

  const LATIN = {
    "I": (P) => { const tb = band(P, 0, .15), bb = band(P, .85, 1), x = stemX(P); return [[lft(tb), rgt(tb)], [[x, box(P).y0], [x, box(P).y1]], [lft(bb), rgt(bb)]]; },
    "D": (P) => [[TL(P), BL(P)], [TL(P), BL(P)]],
    "O": ring,
    "G": (P) => { const b = box(P), up = P.filter(p => p[1] < b.cy && p[0] > b.cx), mid = P.filter(p => p[0] > b.cx && Math.abs(p[1] - (b.cy + b.h * .08)) < b.h * .08); return [[rgt(up.length ? up : P), lft(mid.length ? mid : P)]]; },
    "R": (P) => { const y = barY(P, .4, .65), m = row(P, y), x0 = box(P).x0; return [[TL(P), BL(P)], [TL(P), [x0, y]], [[(lft(m)[0] + rgt(m)[0]) / 2, y], BR(P)]]; },
    "W": (P) => [[TL(P), TR(P)]],
  };

  // P: 글자 잉크 화소 [x,y] 목록 → 쓰는 순서대로의 획 [[s,e], …] (화소 좌표)
  return function pen(ch, P) {
    if (!P.length) return [];
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) { const f = LATIN[ch.toUpperCase()], L = f ? f(P) : [[TL(P), BR(P)]]; return [[inw(L[0][0], P), inw(L[L.length - 1][1], P)]]; }   // 로마자는 글자 하나가 한 단위
    const cho = CHO[(code / 588) | 0], jung = JUNG[((code % 588) / 28) | 0], jong = JONG[code % 28];
    // 자모 나누기: 떨어진 덩어리 단위로(받침 = 맨 아래 빈 줄 아래, 세로 홀소리 = 가장 오른쪽 덩어리, 가로 홀소리 = 가장 아래 덩어리)
    let all = comps(P), fin = [];
    // 받침 = 글자 바닥까지 내려오고 위쪽 절반 아래에서 시작하는 덩어리(기둥 옆에 나란히 있어도 됨, 완의 ㄴ)
    if (jong) { const bP = box(P), isF = (q) => { const b = box(q); return b.y1 > bP.y1 - bP.h * .15 && b.y0 > bP.y0 + bP.h * .45; }; fin = all.filter(isF).flat(); all = all.filter(q => !isF(q)); }
    // 가로 홀소리(ㅗㅛㅜㅠㅡ)가 받침에 붙어 한 덩어리면(출·줄·굴: ㅜ 꼭지가 ㄹ에 닿음) 맨 위의 넓은 가로획(+꼭지)까지를 가운뎃소리, 그 아래를 받침으로 나눔
    const barSplit = (Q) => {
      if (!jong || !Q.length || !"ㅗㅛㅜㅠㅡ".includes(jung)) return null;
      const bP = box(P), bQ = box(Q), cnt = new Map(); Q.forEach(p => cnt.set(p[1], (cnt.get(p[1]) || 0) + 1));
      let y = bQ.y0; while (y <= bQ.y0 + bQ.h * .3 && (cnt.get(y) || 0) < bP.w * .9) y++;
      if (y > bQ.y0 + bQ.h * .3) return null;   // 맨 위 30% 안에 거의 글자 폭인 가로획이 없음
      while ((cnt.get(y) || 0) >= bP.w * .5) y++;   // 가로획 끝
      const stub = cnt.get(y) || 0;
      if ("ㅜㅠ".includes(jung)) while (y < bQ.y1 && (cnt.get(y) || 0) < Math.max(stub * 2.5, bP.w * .3)) y++;   // 꼭지를 지나 받침 윗줄까지
      const lo = Q.filter(p => p[1] >= y);
      return lo.length > bP.w * .5 ? [Q.filter(p => p[1] < y), lo] : null;
    };
    if (fin.length) { const sp = barSplit(fin); if (sp) { all = [...all, sp[0]]; fin = sp[1]; } }
    const flat = (L) => L.flat(), byX1 = (L) => L.reduce((m, q) => box(q).x1 > box(m).x1 ? q : m), byY1 = (L) => L.reduce((m, q) => box(q).y1 > box(m).y1 ? q : m);
    let ini = [], vow = [];
    // ㅓ·ㅕ·ㅔ·ㅖ의 짧은 가로획이 기둥과 떨어져 있으면(굵은 글자) 기둥 바로 왼쪽의 납작한 덩어리도 가운뎃소리
    const vert = (L) => { const v = byX1(L), bv = box(v), V2 = L.filter(q => { const b = box(q); return q === v || b.x0 >= bv.x0 || ("ㅓㅕㅔㅖㅝㅞ".includes(jung) && b.h < BTHR.k * .15 && b.x1 >= bv.x0 - BTHR.k * .06 && b.y0 >= bv.y0 + bv.h * .15 && b.y1 <= bv.y1); }); return [L.filter(q => !V2.includes(q)), V2]; };
    const hori = (L) => { const h = byY1(L), hy = box(h).y0; const H2 = L.filter(q => q === h || box(q).y0 >= hy); return [L.filter(q => !H2.includes(q)), H2]; };
    if (!all.length) return [];
    if ("ㅗㅛㅜㅠㅡ".includes(jung)) {
      let [a, b] = hori(all);
      // 한 덩어리(구: ㄱ 다리가 ㅜ 가로획에 닿음)면 가장 아래의 거의 글자 폭인 가로획 윗줄에서 나눔, 없으면 빈 줄
      const wideTop = (Q) => { const b = box(Q), cnt = new Map(); Q.forEach(p => cnt.set(p[1], (cnt.get(p[1]) || 0) + 1)); let y = b.y1; while (y > b.y0 + b.h * .3 && (cnt.get(y) || 0) < b.w * .7) y--; if (y <= b.y0 + b.h * .3) return null; while ((cnt.get(y - 1) || 0) >= b.w * .5) y--; return y - 1; };
      if (!a.length) { const Q = flat(all), y = wideTop(Q) ?? topGap(Q); a = [Q.filter(p => p[1] <= y)]; b = [Q.filter(p => p[1] > y)]; }
      let vb = flat(b);
      if (!fin.length) { const sp = barSplit(vb); if (sp) { vb = sp[0]; fin = sp[1]; } }
      ini = flat(a); vow = V[jung](vb);
    } else if (MIX[jung]) {
      let [a, b] = vert(all), hp;
      if (a.length >= 2) { const [a2, h2] = hori(a); a = a2; hp = flat(h2); }
      else { const Q = flat(b), x = stemX(Q, .5, 1) - box(Q).w * .06; hp = Q.filter(p => p[0] < x); b = [Q.filter(p => p[0] >= x)]; }
      ini = flat(a); vow = [...V[MIX[jung][0]](hp.length ? hp : flat(b)), ...V[MIX[jung][1]](flat(b))];
    } else {
      let [a, b] = vert(all);
      if (!a.length) {   // 첫소리와 가운뎃소리가 한 덩어리(명): 기둥(가장 높게 찬 열) 왼쪽으로 가다 첫소리 세로획(높게 찬 열)을 만나는 자리에서 나눔
        const Q = flat(all), bq = box(Q), cnt = new Map(); Q.forEach(([x]) => cnt.set(x, (cnt.get(x) || 0) + 1));
        const c = (x) => cnt.get(x) || 0, sx = stemX(Q, .55, 1), mx = c(sx);
        let l = sx; while (l > bq.x0 && c(l - 1) >= mx * .6) l--;
        let e = l - 1; while (e > bq.x0 && c(e) < mx * .6) e--;
        const x = e > bq.x0 ? e : rightGap(Q);
        a = [Q.filter(p => p[0] <= x)]; b = [Q.filter(p => p[0] > x)];
      }
      ini = flat(a); let vp = flat(b);
      // ㅓ·ㅕ·ㅔ·ㅖ 가로획이 첫소리에 붙어 있으면(명의 ㅁ+ㅕ): 첫소리 오른쪽 세로 기둥(높게 찬 열)에서 잘라 그 오른쪽을 가운뎃소리로
      if ("ㅓㅕㅔㅖ".includes(jung) && ini.length) {
        const bv = box(vp), bi = box(ini);
        const vc = new Map(); vp.forEach(([x]) => vc.set(x, (vc.get(x) || 0) + 1));
        const vmax = Math.max(...vc.values()), sw = [...vc.values()].filter(n => n >= vmax * .5).length;
        // 가운뎃소리에 이미 가로획이 들어 있으면(기둥 폭의 2배보다 넓음) 첫소리를 건드리지 않음(처·쳐·전의 ㅊ·ㅈ)
        if (bv.w <= sw * 2 && bi.x1 >= bv.x0 - BTHR.k * .06) {
          const cnt = new Map(); ini.forEach(([x]) => cnt.set(x, (cnt.get(x) || 0) + 1));
          let sx = bi.x1; while (sx > bi.x0 && (cnt.get(sx) || 0) < bi.h * .45) sx--;
          const mv = ini.filter(p => p[0] > sx && p[1] >= bv.y0 && p[1] <= bv.y1);
          if (mv.length && mv.length < ini.length * .5) { const ms = new Set(mv); ini = ini.filter(p => !ms.has(p)); vp = [...vp, ...mv]; }
        }
      }
      vow = V[jung](vp);
    }
    const rest = flat(all);
    const cons = (j, Q) => { if (!Q.length) return []; if (C[j]) return C[j](Q); const [a, b] = halves(Q); return [...(C[j[0]] ? C[j[0]](a.length ? a : Q) : []), ...(C[j[1]] ? C[j[1]](b.length ? b : Q) : [])]; };
    // 실은 자모 사이만(작가 2026-12-15 "한 자음 모음 내에서는 잇는 선은 표기하지 않아. 최소 단위는 자음모음 한개야"): 자모 = [첫 획의 처음, 마지막 획의 끝]
    // 실 끝은 획 끝 윤곽에서 획 안쪽으로 조금(글자 뒤에 숨게 → 실이 글자 외곽 밖으로 삐져나오지 않음, 작가 2026-12-15)
    const J = (L, Q) => L.length ? [[inw(L[0][0], Q), inw(L[L.length - 1][1], Q)]] : [];
    const used = new Set([...ini, ...fin]), vq = P.filter(p => !used.has(p));
    return [...J(cons(cho, ini.length ? ini : rest), ini.length ? ini : rest), ...J(vow, vq), ...J(cons(jong, fin), fin)];
  };
})();

function strokesOf(ch, font, wt = "400") {
  const key = wt + " " + font + "|" + ch;
  if (strokeMemo.has(key)) return strokeMemo.get(key);
  const k = BTHR.k, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  g.font = `${wt} ${k}px ${font}`;
  const m = g.measureText(ch), pad = Math.round(k * .2);
  const W = Math.ceil(m.width) + pad * 2, H = Math.ceil(k * 1.6), B = Math.round(k * 1.15);
  c.width = W; c.height = H;
  g.font = `${wt} ${k}px ${font}`; g.fillStyle = "#000"; g.textBaseline = "alphabetic"; g.fillText(ch, pad, B);
  const px = g.getImageData(0, 0, W, H).data, P = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 110) P.push([x, y]);
  const em = (p) => [(p[0] - pad) / k, (p[1] - B) / k];
  const out = { asc: m.fontBoundingBoxAscent / k, list: PEN(ch, P).map(([s, e]) => ({ s: em(s), e: em(e) })) };
  if (document.fonts.status === "loaded" && document.fonts.check(`${wt} ${k}px ${font}`)) strokeMemo.set(key, out);   // 글꼴이 다 불러와지기 전(맥에 깔린 다른 판·대신 쓴 글꼴로 잴 수 있음)에는 기억하지 않음
  return out;
}
// 랜딩 버튼의 잇는 실 = 글자 외곽선 모서리를 잇는 선(작가 2026-12-15 일러스트에서 [방명록 남기기]를 직접 이음 + "그냥 선을 기준으로 잇는게 아닌, 글자 등 외곽선을 만들어서, 외곽선을 기준으로 이어야해",
// 작은 버튼은 "원래대로"). 버튼_괄호_1920.ai: [방명록 남기기] = 작가가 그린 점 그대로, [시작하기] = 같은 규칙으로 글꼴 외곽선에서 잰 점(맞닿은 자모는 한 덩어리, 들어감 = 첫 획 끝 왼쪽 위 모서리, 나감 = 마지막 획 끝 모서리 중 다음 쪽, ㅇ = 위 → 오른쪽 아래).
// 단위 em, 원점 = 첫 글자 왼쪽(글자 자리)·기준선. 점 순서 = 첫 덩어리의 처음, 그 끝, 다음 덩어리의 처음 … 마지막 끝(btnThread가 앞뒤에 괄호 점을 붙여 둘씩 이음)
const OUTLINE_THREAD = {
  "방명록 남기기": { pts: [[0.1471, -0.71886], [0.55142, -0.32305], [0.7244, -0.75921], [0.74562, -0.26787], [0.48669, -0.21905], [0.76244, 0.00619], [1.26456, -0.7157], [1.87049, -0.26893], [1.72206, -0.21377], [1.89594, 0.01244], [2.44035, -0.7454], [3.128, -0.20605], [2.4223, -0.11903], [2.9996, 0.12239], [4.01517, -0.71675], [4.46484, -0.41033], [4.58263, -0.75574], [4.62469, -0.28458], [4.12737, -0.20658], [4.67496, 0.1261], [5.16682, -0.66978], [5.10315, -0.15564], [5.72394, -0.75735], [5.81468, 0.08312], [6.25081, -0.63638], [6.20308, -0.16042], [6.8191, -0.76371], [6.91142, 0.08312]] },
  "GRID": { pl: 0.51509, pr: 0.42805, pts: [[0.14233, -0.60728], [0.44936, -0.00962], [0.65665, -0.64633], [1.03983, -0.0078], [1.21962, -0.64629], [1.58036, -0.00962], [1.79765, -0.64633], [2.08739, -0.05682]] },
  "ROW": { pl: 0.48509, pr: 0.44605, pts: [[0.08862, -0.64635], [0.47183, -0.0078], [0.70812, -0.60637], [0.95586, -0.04962], [1.17665, -0.64633], [1.57623, -0.01042]] },
  "완료": { pl: 0.46809, pr: 0.35705, pts: [[0.1979, -0.63771], [0.67023, -0.29853], [0.76466, -0.75932], [0.76464, -0.11494], [0.33714, -0.13216], [0.83835, 0.06467], [1.34064, -0.70933], [2.02236, -0.05333]] },
  "처음으로": { pl: 0.43109, pr: 0.35705, pts: [[0.26962, -0.71635], [0.51935, -0.67262], [0.16864, -0.54833], [0.64036, -0.13597], [0.61865, -0.38333], [0.85536, 0.08938], [1.34664, -0.63855], [1.87289, -0.49827], [1.22568, -0.32935], [2.02236, -0.28362], [1.34665, -0.17033], [1.90136, 0.12338], [2.4975, -0.63855], [2.95985, -0.34821], [2.32163, -0.05535], [3.11836, -0.05533], [3.53265, -0.70633], [4.21436, -0.05433]] },
};
// 작은 버튼(작가 2026-12-15 "지금 일러스트레이터에서 수정한거 웹에 적용하자"): 일러스트의 괄호 자리·다리·실 굵기 그대로.
// 괄호 선 가운데가 기준선 위 50.61/44em·아래 20.40/44em(랜딩과 같은 비율), 왼쪽·오른쪽은 표의 pl·pr(글자 자리 ↔ 괄호 선 가운데, em),
// 다리 = 선 가운데부터 .27902em(바깥 끝부터 + 괄호 굵기 반), 잇는 실 = 1920에서 0.3px(랜딩 글자 --cvb 44px 기준 비율). 표에 없는 버튼(영수증 이전·다음 등)은 그대로
function tuneBtn(b) {
  const t = b.querySelector("span")?.firstChild?.textContent, o = t && OUTLINE_THREAD[t];
  if (!o || o.pl === undefined) return;
  const h = "var(--bw) / 2";
  b.style.padding = `calc(.0825em + ${h}) calc(${o.pr}em + ${h}) calc(.08137em + ${h}) calc(${o.pl}em + ${h})`;
  b.style.lineHeight = "1.45";                                                   // 위 여백 값은 줄 높이 1.45 기준(쓰는 단 버튼은 1.6을 물려받아 2px 커졌음)
  b.style.setProperty("--leg", `calc(.27902em + ${h})`);
  b.style.setProperty("--tw", "calc(var(--cvb) * .3 / 44)");
}
function btnThread(b) {
  b.querySelector(".bthr")?.remove();
  const sp = b.querySelector("span"), br = b.getBoundingClientRect();
  if (!sp || !br.height) return;
  const cs = getComputedStyle(b), fs = parseFloat(cs.fontSize), font = cs.fontFamily;
  const bt = fs * .28, lw = parseFloat(cs.getPropertyValue("--bw")) || 1.3;                                  // 괄호 다리 길이(.28em)·굵기 = style.css 버튼 괄호
  const pts = [[lw / 2, br.height - bt]];                                       // 처음 = 아래 괄호 왼쪽 꺾인 끝
  const tn = sp.firstChild, txt = tn?.textContent || "";
  const OT = OUTLINE_THREAD[txt]?.pts;
  if (OT && tn) {                                                                // 일러스트에서 이은 버튼: 외곽선 모서리 점(실 끝은 외곽선 안으로 글자 0.6/44)
    const leg = parseFloat(getComputedStyle(b, "::before").height) || bt, ins = fs * .6 / 44 * Math.SQRT1_2;
    const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, 1);
    const q = document.createElement("s"); q.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; sp.append(q);
    const ox = r.getBoundingClientRect().left - br.left, base = q.getBoundingClientRect().top - br.top; q.remove();
    pts[0] = [lw - ins, br.height - leg + ins];                                   // 아래 괄호 왼쪽 다리 위 안쪽 모서리(다리 안으로)
    OT.forEach(([x, y]) => pts.push([ox + x * fs, base + y * fs]));
    pts.push([br.width - lw + ins, leg - ins]);                                   // 위 괄호 오른쪽 다리 아래 안쪽 모서리
  } else
  for (let i = 0; i < txt.length; i++) {
    if (!txt[i].trim()) continue;
    const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1);
    const cr = r.getBoundingClientRect(), st = strokesOf(txt[i], font, cs.fontWeight);
    const ox = cr.left - br.left, base = cr.top - br.top + st.asc * fs;
    st.list.forEach(o => pts.push([ox + o.s[0] * fs, base + o.s[1] * fs], [ox + o.e[0] * fs, base + o.e[1] * fs]));
  }
  if (!(OT && tn)) pts.push([br.width - lw / 2, bt]);   // 끝 = 위 괄호 오른쪽 꺾인 끝
  let d = "";
  for (let i = 0; i + 1 < pts.length; i += 2) d += `M${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)}L${pts[i + 1][0].toFixed(2)} ${pts[i + 1][1].toFixed(2)}`;   // 앞 자모의 끝 → 다음 자모의 처음
  const NS = "http://www.w3.org/2000/svg", sv = document.createElementNS(NS, "svg"), pa = document.createElementNS(NS, "path");
  sv.setAttribute("class", "bthr"); sv.setAttribute("aria-hidden", "true");
  sv.setAttribute("width", br.width); sv.setAttribute("height", br.height);
  pa.setAttribute("d", d); sv.append(pa); b.prepend(sv);
}

function fills() {
  document.querySelectorAll(".menu button:not(.sw)").forEach(b => {   // 색 견본은 채움 대신 실을 꿰는 호버(threadSwatch)
    tuneBtn(b);
    b.querySelector(".fill")?.remove(); b.querySelector(".bthr")?.remove();   // 실은 채움 안 반전 글에 복사되지 않게 먼저 뺌
    const br = b.getBoundingClientRect(), cs = getComputedStyle(b), em = parseFloat(cs.fontSize);
    if (!br.height) return;
    let mark = null;
    const box = br;                                                 // 괄호 선까지 다 덮음(작가 2026-12-14 "대괄호가 아예 덮이게"): 전에는 위아래 괄호 선 굵기만큼 비워 선이 남았음
    // 글 끝 기준점(높이 0 상자): 원래 글과 채움 안 반전 글의 자리를 맞추는 데 씀
    const pin = (sp) => { const q = document.createElement("s"); q.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; sp.append(q); const r = q.getBoundingClientRect(); q.remove(); return r; };
    if (!b.classList.contains("sw")) {                              // 색 견본은 괄호가 없어 버튼 전체
      mark = pin(b.querySelector("span"));
    }
    // 채움 판은 화면 픽셀 경계에 맞춤(버튼이 소수점 위치에 있으면 올 끝·올 사이가 비침. 반 px로 맞추면 레티나에서 올 사이가 비쳐서 정수로)
    // 바깥쪽으로 맞춤(왼쪽·위 내림, 오른쪽·아래 올림): 소수점 위치에서도 괄호 선이 반 px도 안 남게
    const px = Math.round;
    const L = Math.floor(box.left), T = Math.floor(box.top), dx = L - br.left, dy = T - br.top;
    const w = Math.ceil(box.right) - L, h = Math.ceil(box.bottom) - T;
    const n = Math.max(4, Math.round(h / (em * .25))), html = b.innerHTML, pad = getComputedStyle(b).padding;
    const f = document.createElement("span"); f.className = "fill"; f.setAttribute("aria-hidden", "true");
    f.style.cssText = `left:${dx}px;top:${dy}px;width:${w}px;height:${h}px`;   // [ ] 괄호로 되돌림: 버튼 전체를 채움
    for (let j = 0; j < n; j++) {
      const y0 = px(j * h / n), y1 = px((j + 1) * h / n), k = n - 1 - j;   // k = 아래에서 몇 번째 올
      const i = document.createElement("i");
      if (k % 2) i.className = "rl";
      // 올마다 1px 아래로 겹침: 버튼이 소수점 위치(랜딩 가운데 정렬 등)면 올 경계가 반 픽셀에 걸려 흰 줄이 비쳤음(작가 2026-12-14 "버튼 호버시 가로줄 빈틈")
      // 아래 올이 DOM에서 뒤라 겹친 1px 위에 그려지므로 모양은 그대로
      i.style.cssText = `top:${y0}px;height:${y1 - y0 + (j < n - 1 ? 1 : 0)}px;` + fillTiming(n, k, j);
      const lab = document.createElement("b"); lab.className = "lab"; lab.style.cssText = `left:${-dx}px;top:${-dy - y0}px;padding:${pad}`; lab.innerHTML = html;
      i.append(lab); f.append(i);
    }
    b.append(f);
    // 버튼이 줄 높이(색 견본)에 맞춰 늘어나면 원래 글은 가운데로 내려가는데 반전 글은 위에 붙어 어긋남 → 잰 만큼 옮김
    if (mark && f.getClientRects().length) {                         // 숨은 채움(display none)은 잴 수 없어 건너뜀
      const m = pin(f.querySelector(".lab span")), ex = mark.left - m.left, ey = mark.top - m.top;
      if (Math.abs(ex) > .01 || Math.abs(ey) > .01) f.querySelectorAll(".lab").forEach(lab => {
        lab.style.left = parseFloat(lab.style.left) + ex + "px"; lab.style.top = parseFloat(lab.style.top) + ey + "px";
      });
    }
    btnThread(b);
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
  try { await Promise.all([document.fonts.load(`16px "Monoplex KR"`), document.fonts.load(`600 16px "Monoplex KR"`), document.fonts.load(`16px "Geodeup2"`, "가")]); } catch {}
  document.querySelectorAll(".menu button:not(.sw)").forEach(tuneBtn);   // 버튼 크기를 먼저 정함(일러스트 여백)
  layout(); sizeBody(); buildSwatches(); fills();
  entries = DEMO !== null ? demoEntries() : load(); looks.length = 0;
  if (DEMO === null) guardStore().then((all) => { if (all) { entries = all; looks.length = 0; renderAll(); if (cover.on) buildCover(); } ghSync(); });   // IndexedDB에서 되살린 글이 있으면 다시 그림
  defaultTone();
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
    layout(); sizeBody(); renderAll(); buildSwatches(); if (COVER.use) buildCover(); fills();   // 표지 크기(--cvb)를 먼저 정해야 [ 시작하기 ] 채움을 맞게 잼
    strandChars = []; strandIn.replaceChildren(); updateStrand(false);
    placeShuttle();
  }, 150);
});
start();
