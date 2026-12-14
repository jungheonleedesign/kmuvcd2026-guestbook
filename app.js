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
  RFS = FS;
  LH = Math.round(FS * 1.45);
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
// (작가 2026-12-13 "한 후기만 색이 너무 연해")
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
  const h = Math.round(FS * 1.5), w = Math.round(FS * 3.6), f = Math.max(5, Math.round(h * 0.34)), axis = h / 2, lk = looksFor(1);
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
// 같은 날 "2번으로 해보자"(던지고 멈추기): 실제 베틀처럼 북이 지나가는 동안은 매끄럽게(move초, 끝에서 느려짐), 날실이 위아래로 바뀌는 순간은 멈춤(hold초).
// 한 번 던질 때 chunk칸쯤 나아가고, 멈추는 자리는 늘 날실 선 바로 뒤(띠가 날실을 막 덮은 자리). 던지는 수 = minSteps~maxSteps
const FOLD = { cells: Infinity, gap: 0.08, ease: "power2.out", chunk: 5, minSteps: 3, maxSteps: 14 };   // 2026-12-14 더 부드럽게: 7칸·최대 10 → 5칸·최대 14   // 던짐·멈춤 시간은 BEAT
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
  else typeChar(cur, sym[sh]);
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
   - 브라우저의 '인터넷 사용 기록 삭제(쿠키 및 사이트 데이터)'를 하면 셋 다 지워짐 → 브라우저 밖 파일 백업은 따로 정해야 함 */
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
// 1시간마다 파일로 내려받기(작가 2026-12-14 "1시간마다 내려받기까지 설정하자"): 브라우저 밖(다운로드 폴더)에 기록 전체를 JSON으로.
// 마지막으로 내려받은 뒤 1시간이 지났고 그 사이 새 글이 있을 때만(밤새 그대로면 파일이 쌓이지 않음. Chrome은 누르지 않은 다운로드가
// 이어지면 '여러 파일 다운로드' 확인 창을 띄우는데, 새 글 = 누군가 조작한 뒤라 그 창이 뜰 일이 적음). 1분마다 확인. 미리보기(?demo)에선 안 함
const BACKUP = { every: 60 * 60 * 1000, at: CFG.storeKey + "-backup-at", n: CFG.storeKey + "-backup-n" };
function backupNow() {
  const all = mergeEntries(load(), entries), d = new Date(), p2 = (v) => String(v).padStart(2, "0");
  const name = `guestbook-backup-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(all, null, 1)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  try { localStorage.setItem(BACKUP.at, String(Date.now())); localStorage.setItem(BACKUP.n, String(all.length)); } catch {}
  return name;
}
function backupCheck() {
  if (DEMO !== null) return;
  const last = +localStorage.getItem(BACKUP.at) || 0, lastN = +localStorage.getItem(BACKUP.n) || 0, n = load().length;
  if (!last) { try { localStorage.setItem(BACKUP.at, String(Date.now())); } catch {} return; }   // 처음 켠 때부터 1시간 뒤가 첫 내려받기
  if (Date.now() - last >= BACKUP.every && n > lastN) backupNow();
}
setInterval(backupCheck, 60 * 1000);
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
  // 천이 몇 올이 되는지 실제로 재서 자름: half = 화면 높이 절반까지, full = 다 찬 뒤로도 글이 더 있는 상태(멈춤 확인용)
  const H = innerHeight, rh = GF * COVER.pick, cap = Math.floor(H / rh), wrap = (m) => {
    entries = all.slice(0, m); looks.length = 0;
    const seqs = []; entries.forEach((_, i) => { const th = threadOf(i); if (th.cs.length) seqs.push({ i, em: th.cs.map((ch) => adv(ch, 100) / 100) }); });
    return wrapCloth(GF, seqs, innerWidth).rows;
  };
  let m = 1; const want = DEMO === "half" ? Math.ceil(cap / 2) : cap;
  while (m < all.length && wrap(m) < want) m++;
  return all.slice(0, DEMO === "full" ? Math.min(all.length, m + 80) : m);
}
function save(rec) {
  if (DEMO !== null) { entries.push(rec); return entries; }   // 미리보기는 저장하지 않음
  const all = mergeEntries(load(), entries, [rec]);     // 저장소에서 읽은 것 + 지금 화면에 있는 것 + 새 글(어느 쪽이 비어도 줄지 않음)
  writeAll(all);
  idbPut([rec]);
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
   GRID에 잠깐 있던 '베틀 구조로 이어 짜기' 천(커밋 e8c8b0a·3ecfcbf)을 그대로 표지로 옮김.
   - 날실 = 화면 전체에 세로로 걸린 실(그래픽팀 5번 실). 천 폭(양옆 여백 안)은 정해져 있어요.
   - 씨실 = 남긴 글들의 실(Geodeup + 위아래 반전본)이 오래된 글부터 끊김 없이 이어짐. 맨 아래 올은 왼→오, 다음 올은 오→왼(북의 왕복,
     꺾이는 실은 그리지 않음) → 천이 아래에서 위로 자람. 사람이 바뀌는 자리 = 실 색이 바뀌는 자리.
   - 평직: 올마다 한 칸 어긋나게 날실이 씨실 위로 지나감.
   - 실 크기 고정(조직도 칸 GF). 화면 위까지 차면 그 상태로 멈춤(그 뒤 글은 천에 더하지 않음).
   - 천 위 빈 날실 = 아직 안 짠 곳, 그 가운데에 '방명록'(바탕색 라벨). 글이 없으면 빈 날실 + 제목만. 정지 캔버스에 한 번 그림 */
const COVER = { use: !/[?&]nocover\b/.test(location.search), bandA: 0.18, pick: 2.1, warpMin: 5, weftA: 0.3 };   // weftA = 씨실(글자 실) 불투명도: 가득 차면 산만해서 옅게, 세로 날실은 그대로(작가 2026-12-14 "배경의 실을 좀 투명도를 높이자" → "세로실은 그대로 두자")   // bandA = 실마다 바탕(그 사람 색) 불투명도 · 한 올 높이 = 글자의 2.1배(글자 + 반전본이 가장 벌어질 때 잉크 끝 ±1.025em 실측 → 위아래 올의 실이 안 겹침. 올 사이 틈은 실 색 바탕이 메움) · 날실 최소 간격(px)
const cover = { el: $("cover"), cv: $("cvCloth"), on: COVER.use, tw: null };
// 랜딩(작가 2026-12-14 "초반에 랜딩으로 아까 쌓인 실이 표현되게 하자"): 기본으로 켬. 주소 끝에 ?nocover를 붙이면 표지 없는 판
if (!COVER.use) cover.el.classList.remove("on");
const cssVar = (k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
const warpImg = new Image();
warpImg.onload = () => { if (cover.on) buildCover(); };
warpImg.src = "assets/thread/warp05.svg";
// 글자 크기 g에서 씨실을 천 폭에 이어 놓기: 글자마다 { i 글, q 실 글자 번호, r 올, x, w }. 올이 넘치면 다음 올로(글자 단위)
function wrapCloth(g, seqs, inner) {
  const out = [];
  let r = 0, x = 0;
  for (const s of seqs) for (let q = 0; q < s.em.length; q++) {
    const w = s.em[q] * g;
    if (x + w > inner + 1e-6 && x > 0) { r++; x = 0; }
    out.push({ i: s.i, q, r, x, w });
    x += w;
  }
  return { gl: out, rows: out.length ? r + 1 : 0 };
}
function buildCover() {
  if (!GF) return;                                          // 날실 그림이 layout() 전에 먼저 읽히면 크기가 아직 없음(시작 때 다시 그림)
  const vw = innerWidth, vh = innerHeight, d = DPR(), rs = document.documentElement.style;
  const box = { x: 0, w: vw, top: 0, bot: vh };   // 여백 없음: 아래(작가 2026-12-14 "랜딩에서 화면 아래 여백을 두지 말자")·양옆("실이 화면 양쪽 끝까지 채울거야")·위("끝까지차면") 모두 화면 끝까지
  const seqs = [];
  entries.forEach((_, i) => { const th = threadOf(i); if (th.cs.length) seqs.push({ i, em: th.cs.map((ch) => adv(ch, 100) / 100) }); });
  // 실 크기는 고정(GF). 오래된 글부터 아래 올에서 위로 쌓이고, 화면 위까지 차면 그 상태로 멈춤: 그 뒤 글은 천에 더하지 않음
  // (작가 2026-12-14 "끝까지차면, 그 상태로 안변하게". 전에는 다 들어가게 실을 줄이고 최소에서 넘치면 오래된 올이 감겨 나가 늘 바뀌었음)
  const H = box.bot - box.top, g = GF, rh = g * COVER.pick, cap = Math.max(1, Math.floor(H / rh));
  const { gl } = wrapCloth(g, seqs, box.w), off = 0;
  for (const p of gl) p.X = p.r % 2 === 0 ? box.x + p.x : box.x + box.w - p.x - p.w;   // 아래 첫 올(0번) = 왼→오, 다음 올 = 오→왼
  const rowY = (r) => box.bot - (r - off + 0.5) * rh;     // 올 r의 가운데(축)

  const cv = cover.cv;
  cv.width = vw * d; cv.height = vh * d; cv.style.width = vw + "px"; cv.style.height = vh + "px";
  const ctx = cv.getContext("2d");
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, vw, vh);
  // 날실: 화면 전체(천 위 빈 날실 = 아직 안 짠 곳). 촘촘하면 몇 가닥 건너 하나씩
  const step = Math.max(1, Math.ceil(COVER.warpMin / g)), k0 = -Math.ceil(box.x / g / step) - 1;
  const warpX = (k) => box.x + (k * step + 0.5) * g;
  let strip = null;
  if (warpImg.complete && warpImg.naturalWidth) {
    const ww = Math.max(1, Math.round(Math.min(g * 0.2, FS * 0.2) * d)), hh = Math.ceil(box.bot * d);
    const st = document.createElement("canvas"); st.width = ww; st.height = hh;
    const sc = st.getContext("2d"), seg = (ww * 132.428) / 24.02;
    for (let y = 0; y < hh; y += seg) sc.drawImage(warpImg, 0, y, ww, seg);
    strip = { st, ww };
    for (let k = k0; warpX(k) < vw + g; k++) ctx.drawImage(st, warpX(k) - ww / d / 2, 0, ww / d, box.bot);
  }
  // 씨실: 올마다 그 올이 차지한 구간을 바탕색으로 덮고(날실 가림) 그 사람 색 실 글자 + 위아래 반전본
  const vis = gl.filter((p) => p.r < cap), span = new Map();   // 화면에 들어가는 올까지만(꽉 찬 뒤의 글은 안 그림)
  for (const p of vis) {
    const s = span.get(p.r);
    if (!s) span.set(p.r, [p.X, p.X + p.w]); else { if (p.X < s[0]) s[0] = p.X; if (p.X + p.w > s[1]) s[1] = p.X + p.w; }
  }
  ctx.fillStyle = cssVar("--paper");
  for (const [r, [a, b]] of span) ctx.fillRect(a - 0.25, rowY(r) - rh / 2, b - a + 0.5, rh);
  // 실마다 바탕(작가 2026-12-14 "좀더 천의 느낌 … 지금은 너무 파편화된 느낌" → 'A 실마다 바탕 + B 올을 바짝, 색을 넣자'):
  // 한 올 안에서 같은 사람의 구간을 그 사람 실 색으로 옅게 깔아, 띄엄띄엄한 Geodeup 모듈이 한 가닥 실의 결로 읽히게. 사람이 바뀌는 자리 = 색이 바뀌는 자리
  ctx.globalAlpha = COVER.bandA;
  for (let k = 0; k < vis.length; ) {
    const p = vis[k]; let e = k;
    while (e + 1 < vis.length && vis[e + 1].r === p.r && vis[e + 1].i === p.i) e++;
    const xs = vis.slice(k, e + 1), a = Math.min(...xs.map((q) => q.X)), b = Math.max(...xs.map((q) => q.X + q.w));
    ctx.fillStyle = colorOf(p.i);
    ctx.fillRect(Math.round(a), Math.round(rowY(p.r) - rh / 2), Math.round(b) - Math.round(a), Math.round(rowY(p.r) + rh / 2) - Math.round(rowY(p.r) - rh / 2));
    k = e + 1;
  }
  ctx.globalAlpha = 1;
  ctx.font = `${g}px "Geodeup2"`; ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = COVER.weftA;
  let li = -1, lk = null, th = null;
  for (const p of vis) {
    if (p.i !== li) { li = p.i; th = threadOf(li); lk = looksOf(li); ctx.fillStyle = colorOf(li); }
    const y = rowY(p.r), ch = th.cs[p.q], hb = hBase(lk[th.js[p.q]], g, 0);
    ctx.setTransform(d, 0, 0, d, p.X * d, y * d); ctx.fillText(ch, 0, hb);
    ctx.setTransform(d, 0, 0, -d, p.X * d, y * d); ctx.fillText(ch, 0, hb);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
  // 평직: 올마다 한 칸 어긋나게 (올 + 날실) 홀수 자리는 날실이 씨실 위로. 올 높이만 한 날실 조각 두 벌(짝·홀 올)을 깔아 두고 구간만 잘라 붙임
  if (strip && span.size) {
    const { st, ww } = strip, W = Math.ceil(vw * d), h = Math.max(1, Math.ceil(rh * d));
    const over = [0, 1].map((par) => {
      const oc = document.createElement("canvas"); oc.width = W; oc.height = h;
      const c = oc.getContext("2d");
      for (let k = k0; warpX(k) < vw + g; k++) if ((((k + par) % 2) + 2) % 2) c.drawImage(st, 0, 0, ww, h, Math.round(warpX(k) * d - ww / 2), 0, ww, h);
      return oc;
    });
    for (const [r, [a, b]] of span) {
      const src = over[r % 2], sx = Math.max(0, Math.floor(a * d)), sw = Math.min(src.width, Math.ceil(b * d)) - sx;
      if (sw > 0) ctx.drawImage(src, sx, 0, sw, src.height, sx / d, rowY(r) - rh / 2, sw / d, rh);
    }
  }
  // 큰 로고 + 작은 '방명록'(바탕색 라벨): 늘 화면 가운데(작가 2026-12-14 "로고와 방명록은 중앙정렬")
  // 큰 로고 + [ 방명록 남기기 ](작가 2026-12-14 "방명록 임을 드러낼 다른 방법 없나? 로고와 충돌해" → '버튼 문구로'). 로고 폭 = 상자 높이 × 7.12, 화면 폭 50% 안
  const cl = Math.round(Math.min(vh * 0.085, vw * 0.5 / 7.12)), cg = Math.round(cl * 0.6), cp = Math.round(cl * 0.45);
  rs.setProperty("--cvl", cl + "px"); rs.setProperty("--cvg", cg + "px"); rs.setProperty("--cvp", cp + "px");
  rs.setProperty("--cvb", Math.max(FS, Math.round(cl * 0.3)) + "px");   // [ 시작하기 ] 글자(1080p 약 28px)
  rs.setProperty("--cvy", Math.round(vh / 2) + "px");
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
function fills() {
  document.querySelectorAll(".menu button:not(.sw)").forEach(b => {   // 색 견본은 채움 대신 실을 꿰는 호버(threadSwatch)
    b.querySelector(".fill")?.remove();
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
    f.style.cssText = `left:${dx}px;top:${dy}px;width:${w}px;height:${h}px`;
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
  entries = DEMO !== null ? demoEntries() : load(); looks.length = 0;
  if (DEMO === null) guardStore().then((all) => { if (all) { entries = all; looks.length = 0; renderAll(); if (cover.on) buildCover(); } });   // IndexedDB에서 되살린 글이 있으면 다시 그림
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
