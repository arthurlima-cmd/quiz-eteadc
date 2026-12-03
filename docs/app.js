// Quiz ETEADC — telas do professor (#professor) e do estudante (padrão)
import { PROFESSOR_EMAILS, MAX_JOGADORES, firebaseConfig } from "./config.js?v=20261202b";
let fb;

const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const L = "ABCDE";
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
let offset = 0;
const now = () => Date.now() + offset;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};

// Formas dos cartões (triângulo, losango, círculo, quadrado, estrela)
const SH = [
  '<polygon points="20,4 37,35 3,35"/>',
  '<polygon points="20,2 38,20 20,38 2,20"/>',
  '<circle cx="20" cy="20" r="17"/>',
  '<rect x="4" y="4" width="32" height="32" rx="3"/>',
  '<polygon points="20,2 25,15 39,15 28,24 32,38 20,30 8,38 12,24 1,15 15,15"/>'
];
const shape = (i) => `<svg class="sh" viewBox="0 0 40 40" aria-hidden="true" fill="${i === 2 ? "#1F2433" : "#fff"}">${SH[i]}</svg>`;
const CHECK = '<svg class="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>';
const LOGO = '<div class="badge"><img src="logo-eteadc.png" alt="ETE Antônio Dourado Cavalcanti"></div>';
const header = (right = "") => `<div class="top">${LOGO}<div class="t">ETE Antônio Dourado Cavalcanti<small>Quiz de Design Gráfico • 2º TDG</small></div><div class="r">${right}</div></div>`;
const foot = '<div class="foot">Técnico em Design Gráfico • Prof. Arthur Lima</div>';
const dots = '<div class="wait" aria-hidden="true"><i></i><i></i><i></i></div>';
const msgErro = (e) => {
  const c = e && e.code ? String(e.code) : "";
  if (c.includes("permission")) return "Sem permissão. Confira o e-mail autorizado e as regras do Firestore.";
  if (c.includes("unavailable") || c.includes("network")) return "Sem conexão com o servidor. Verifique a internet.";
  return (e && e.message) ? e.message : "Algo deu errado. Tente de novo.";
};
function ranked(players) {
  const s = [...players].sort((a, b) => (b.score || 0) - (a.score || 0) || String(a.name).localeCompare(String(b.name)));
  let last = null, pos = 0;
  s.forEach((p, i) => { if (p.score !== last) { pos = i + 1; last = p.score; } p.pos = pos; });
  return s;
}
function confetti() {
  const box = document.createElement("div"); box.className = "confetti";
  const cols = ["#E72B3B", "#2F6FD0", "#F2C21B", "#27A85B", "#B12E76", "#F6A334"];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement("i");
    c.style.left = Math.random() * 100 + "vw"; c.style.background = cols[i % cols.length];
    c.style.animationDuration = 2.5 + Math.random() * 2.5 + "s"; c.style.animationDelay = 1.6 + Math.random() * 1.5 + "s";
    box.appendChild(c);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 8000);
}

// =====================================================================
// PROFESSOR
// =====================================================================
const H = { user: null, qs: [], qById: {}, pin: null, game: null, players: [], answers: [], un: [], unA: null, view: "", revealing: -1, tick: null };

async function host() {
  document.title = "Quiz ETEADC – Professor";
  const u = await fb.waitUser();
  if (u && !u.isAnonymous && PROFESSOR_EMAILS.includes(u.email)) return hostReady(u);
  hostLogin(u && !u.isAnonymous ? `O e-mail ${u.email} não está autorizado.` : "");
}
function hostLogin(err) {
  $app.innerHTML = `<div class="center"><div class="badge">${LOGO.match(/<img[^>]+>/)[0]}</div>
    <div class="panel stack"><h1>Painel do professor</h1><p class="muted">Entre com a conta Google cadastrada para criar partidas.</p>
    ${err ? `<div class="err">${esc(err)}</div>` : ""}<button class="btn" id="g">Entrar com Google</button></div>
    <p class="muted">Estudante? Abra o site sem o “#professor” no endereço.</p></div>${foot}`;
  document.getElementById("g").onclick = async () => {
    try {
      const u = await fb.signInProfessor();
      if (!PROFESSOR_EMAILS.includes(u.email)) { await fb.logout(); return hostLogin(`O e-mail ${u.email} não está autorizado.`); }
      hostReady(u);
    } catch (e) { hostLogin(msgErro(e)); }
  };
}
async function hostReady(u) {
  H.user = u;
  try { offset = await fb.serverOffset(u.uid); } catch { offset = 0; }
  await loadBank();
  const saved = store.get("quiz_host_pin");
  if (saved) {
    const g = await fb.getGame(saved).catch(() => null);
    if (g && g.hostUid === u.uid && g.state !== "podium") return hostSetup("", saved);
  }
  hostSetup();
}
async function loadBank() {
  try { H.qs = await fb.loadQuestions(); } catch (e) { H.qs = []; H.bankErr = msgErro(e); }
  H.qById = Object.fromEntries(H.qs.map((q) => [q.id, q]));
}
function hostSetup(msg = "", resumePin = null) {
  cleanup();
  const by = (lv) => H.qs.filter((q) => q.nivel === lv).length;
  const lv = ["Fácil", "Intermediário", "Difícil"];
  $app.innerHTML = `${header(`<button class="btn ghost small" id="out">Sair</button>`)}
  <div class="center" style="max-width:640px"><div class="panel stack">
    <h1>Nova partida</h1>
    ${H.qs.length ? `<p><b>${H.qs.length} perguntas no banco</b> — ${by("Fácil")} fáceis, ${by("Intermediário")} intermediárias, ${by("Difícil")} difíceis.</p>`
      : `<p><b>O banco de perguntas está vazio.</b> Importe o arquivo <i>perguntas.json</i> uma vez.</p>`}
    ${H.bankErr ? `<div class="err">${esc(H.bankErr)}</div>` : ""}${msg ? `<div class="err">${esc(msg)}</div>` : ""}
    <div class="levels">${lv.map((l) => `<label><input type="checkbox" value="${l}" checked> ${l} (${by(l)})</label>`).join("")}</div>
    <button class="btn" id="new" ${H.qs.length ? "" : "disabled"}>Criar partida</button>
    ${resumePin ? `<button class="btn ghost" id="res" style="color:var(--navy);box-shadow:inset 0 0 0 2px var(--navy)">Retomar partida ${esc(resumePin)}</button>` : ""}
    <label class="btn ghost small file" style="color:var(--navy);box-shadow:inset 0 0 0 2px #C9D0EA">Importar / atualizar perguntas.json<input type="file" id="imp" accept=".json,application/json"></label>
    <p class="muted" id="impmsg" style="margin:0"></p>
  </div></div>${foot}`;
  document.getElementById("out").onclick = async () => { await fb.logout(); location.reload(); };
  if (resumePin) document.getElementById("res").onclick = () => hostGame(resumePin);
  document.getElementById("imp").onchange = importFile;
  document.getElementById("new").onclick = async (ev) => {
    const lvls = [...$app.querySelectorAll(".levels input:checked")].map((i) => i.value);
    const sel = H.qs.filter((q) => lvls.includes(q.nivel));
    if (!sel.length) return hostSetup("Marque pelo menos um nível.");
    ev.target.disabled = true;
    try {
      let pin;
      for (let t = 0; t < 8; t++) { pin = String(100000 + Math.floor(Math.random() * 900000)); if (!(await fb.getGame(pin))) break; }
      await fb.createGame(pin, { hostUid: H.user.uid, state: "lobby", qIndex: -1, total: sel.length, order: sel.map((q) => q.id), createdAt: fb.SERVER_TIME });
      store.set("quiz_host_pin", pin);
      hostGame(pin);
    } catch (e) { hostSetup(msgErro(e)); }
  };
}
async function importFile(ev) {
  const f = ev.target.files[0]; const out = document.getElementById("impmsg");
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const list = Array.isArray(data) ? data : data.perguntas;
    if (!Array.isArray(list) || !list.length) throw new Error("O arquivo não tem a lista 'perguntas'.");
    list.forEach((q, i) => {
      if (!q.id || !q.enunciado || !Array.isArray(q.alternativas) || q.alternativas.length !== 5) throw new Error(`Pergunta ${i + 1}: precisa de id, enunciado e 5 alternativas.`);
      if (!(Number.isInteger(q.correta) && q.correta >= 0 && q.correta <= 4)) throw new Error(`Pergunta ${i + 1}: 'correta' deve ser de 0 (A) a 4 (E).`);
      q.ordem = q.ordem ?? i + 1; q.tempo = Number(q.tempo) || 30; q.nivel = q.nivel || "Fácil";
    });
    out.textContent = "Enviando…";
    await fb.importQuestions(list);
    await loadBank();
    hostSetup();
    document.getElementById("impmsg").textContent = `${list.length} perguntas salvas no banco de dados.`;
  } catch (e) { out.textContent = "Erro: " + msgErro(e); }
}
function cleanup() {
  H.un.forEach((f) => f && f()); H.un = [];
  if (H.unA) { H.unA(); H.unA = null; }
  clearInterval(H.tick); H.tick = null; H.view = "";
}
function hostGame(pin) {
  cleanup();
  H.pin = pin; H.game = null; H.players = []; H.answers = []; H.revealing = -1;
  H.un.push(fb.watchGame(pin, (g) => {
    if (!g) { store.del("quiz_host_pin"); return hostSetup("A partida não foi encontrada."); }
    const prevQ = H.game && H.game.qIndex;
    H.game = g;
    if (g.state === "question" && (H.unA === null || prevQ !== g.qIndex)) {
      if (H.unA) H.unA();
      H.answers = [];
      H.unA = fb.watchAnswers(pin, g.qIndex, (a) => { H.answers = a; hostLive(); });
    }
    renderHost();
  }));
  H.un.push(fb.watchPlayers(pin, (p) => { H.players = p; renderHost(true); }));
  H.tick = setInterval(hostLive, 250);
}
function renderHost(playersOnly) {
  const g = H.game; if (!g) return;
  const key = g.state + ":" + g.qIndex;
  if (playersOnly && (g.state === "question" || g.state === "reveal")) return hostLive();
  if (playersOnly && g.state === "lobby" && H.view === key) return lobbyPlayers();
  if (playersOnly && H.view === key && (g.state === "podium" || g.state === "ranking")) return;
  if (!playersOnly && H.view === key && g.state !== "reveal") return hostLive();
  H.view = key;
  ({ lobby: hostLobby, question: hostQuestion, reveal: hostReveal, ranking: hostRanking, podium: hostPodium }[g.state] || hostLobby)();
}
function joinUrl() { return location.origin + location.pathname + "?pin=" + H.pin; }
function hostLobby() {
  const url = joinUrl();
  $app.innerHTML = `${header(`<button class="btn ghost small" id="back">Voltar</button>`)}
  <div class="lobby"><div class="panel pinbox"><div class="lbl">Entre pelo celular em</div>
    <div class="url">${esc(location.host + location.pathname)}</div>
    <div class="lbl" style="margin-top:10px">e digite o PIN</div><div class="pin">${esc(H.pin)}</div><div id="qr"></div></div>
    <div><div class="count"><span id="cnt"></span><span class="r" style="margin-left:auto"><button class="btn" id="go">Começar</button></span></div>
    <p class="muted" style="margin:0 0 10px">Toque num nome para remover o estudante.</p><div class="chips" id="chips"></div></div></div>${foot}`;
  document.getElementById("back").onclick = () => hostSetup("", H.pin);
  document.getElementById("go").onclick = () => startQuestion(0);
  try { if (window.QRCode) new QRCode(document.getElementById("qr"), { text: url, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M }); } catch { }
  lobbyPlayers();
}
function lobbyPlayers() {
  const c = document.getElementById("chips"); if (!c) return;
  const n = H.players.length;
  document.getElementById("cnt").textContent = `${n} de ${MAX_JOGADORES} estudantes`;
  document.getElementById("go").disabled = n === 0;
  const ps = [...H.players].sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  c.innerHTML = ps.length ? ps.map((p) => `<button class="chip" data-u="${esc(p.uid)}" title="Remover">${esc(p.name)}</button>`).join("")
    : `<p class="muted">Aguardando estudantes…</p>`;
  c.querySelectorAll(".chip").forEach((b) => b.onclick = async () => {
    const p = H.players.find((x) => x.uid === b.dataset.u);
    if (p && confirm(`Remover “${p.name}” da partida?`)) fb.removePlayer(H.pin, p.uid).catch(() => { });
  });
}
async function startQuestion(i) {
  const q = H.qById[H.game.order[i]];
  if (!q) return hostSetup("Uma pergunta da partida não está mais no banco.");
  await fb.updateGame(H.pin, {
    state: "question", qIndex: i, qStart: fb.SERVER_TIME, reveal: null,
    q: { nivel: q.nivel, enunciado: q.enunciado, alternativas: q.alternativas, tempo: q.tempo }
  });
}
const optsHtml = (alts, extra = () => "") => `<div class="opts">${alts.map((a, i) =>
  `<div class="opt o${i}" data-i="${i}">${shape(i)}<span class="lt">${L[i]}</span><span>${esc(a)}</span>${extra(i)}</div>`).join("")}</div>`;
function qHeader(g, right) {
  return `<div class="qhead"><span class="pill">Pergunta ${g.qIndex + 1} de ${g.total}</span><span class="pill lv-${esc(g.q.nivel)}">${esc(g.q.nivel)}</span>${right}</div>`;
}
const stage = (g, opts) => {
  const long = g.q.enunciado.length > 320;
  return `<div class="stage ${long ? "split" : ""}"><div class="panel"><div class="qtext ${long ? "long" : ""}">${esc(g.q.enunciado)}</div></div>${opts}</div>`;
};
function hostQuestion() {
  const g = H.game;
  $app.innerHTML = `${header(`<span class="pill" id="ans">0 respostas</span><button class="btn small" id="skip">Encerrar tempo</button>`)}
  ${qHeader(g, `<div class="timer" id="tm"><span id="tms">${g.q.tempo}</span></div>`)}
  ${stage(g, optsHtml(g.q.alternativas))}${foot}`;
  document.getElementById("skip").onclick = () => doReveal();
  hostLive();
}
function hostLive() {
  const g = H.game; if (!g) return;
  if (g.state === "lobby") return lobbyPlayers();
  if (g.state !== "question") return;
  const active = H.players.length;
  const answered = H.answers.filter((a) => H.players.some((p) => p.uid === a.uid)).length;
  const el = document.getElementById("ans"); if (el) el.textContent = `${answered} de ${active} responderam`;
  const total = g.q.tempo * 1000;
  const rem = Math.max(0, (g.qStart || now()) + total - now());
  const tm = document.getElementById("tm");
  if (tm) { tm.style.setProperty("--p", (rem / total).toFixed(3)); document.getElementById("tms").textContent = Math.ceil(rem / 1000); }
  if (rem <= 0 || (active > 0 && answered >= active)) doReveal();
}
async function doReveal() {
  const g = H.game; if (!g || g.state !== "question" || H.revealing === g.qIndex) return;
  H.revealing = g.qIndex;
  const i = g.qIndex, q = H.qById[g.order[i]], dur = q.tempo * 1000;
  try {
    const ans = await fb.getAnswers(H.pin, i);
    const byUid = Object.fromEntries(ans.map((a) => [a.uid, a]));
    const counts = [0, 0, 0, 0, 0];
    const rows = H.players.map((p) => {
      const a = byUid[p.uid]; let pts = 0, ok = false, ch = null;
      if (a && Number.isInteger(a.choice)) {
        ch = a.choice; counts[ch]++; ok = ch === q.correta;
        if (ok) { const el = Math.min(Math.max((a.at || g.qStart) - g.qStart, 0), dur); pts = Math.round(1000 * (1 - 0.5 * el / dur)); }
      }
      return { uid: p.uid, name: p.name, score: (p.score || 0) + pts, hits: (p.hits || 0) + (ok ? 1 : 0), last: { q: i, choice: ch, correct: ok, points: pts } };
    });
    ranked(rows);
    await fb.updatePlayers(H.pin, rows.map((r) => ({ uid: r.uid, data: { score: r.score, hits: r.hits, last: r.last, rank: r.pos } })));
    await fb.updateGame(H.pin, { state: "reveal", reveal: { correta: q.correta, justificativa: q.justificativa || "", fonte: q.fonte || "", counts, answered: ans.length } });
  } catch (e) { H.revealing = -1; alert("Não foi possível mostrar a resposta: " + msgErro(e)); }
}
function hostReveal() {
  const g = H.game, r = g.reveal; if (!r) return;
  const tot = Math.max(1, r.counts.reduce((a, b) => a + b, 0));
  $app.innerHTML = `${header(`<button class="btn small" id="nx">Ver ranking</button>`)}
  ${qHeader(g, `<span class="pill" style="margin-left:auto">${r.counts[r.correta]} de ${H.players.length} acertaram</span>`)}
  ${stage(g, optsHtml(g.q.alternativas, (i) => `<span class="n">${i === r.correta ? CHECK : ""} ${r.counts[i]}</span>`))}
  <div class="just"><b>Resposta: ${L[r.correta]}.</b> ${esc(r.justificativa)}${r.fonte ? `<small>Fonte: ${esc(r.fonte)}</small>` : ""}</div>${foot}`;
  $app.querySelectorAll(".opt").forEach((o) => {
    const i = +o.dataset.i;
    if (i === r.correta) o.classList.add("right"); else o.classList.add("dim");
    o.title = `${Math.round(100 * r.counts[i] / tot)}% das respostas`;
  });
  document.getElementById("nx").onclick = () => fb.updateGame(H.pin, { state: "ranking" });
}
function hostRanking() {
  const g = H.game, last = g.qIndex + 1 >= g.total;
  const top = ranked(H.players).slice(0, 5);
  $app.innerHTML = `${header(`<button class="btn small" id="nx">${last ? "Ver pódio" : "Próxima pergunta"}</button>`)}
  <h1 style="text-align:center">Ranking</h1><p class="muted" style="text-align:center;margin-top:0">Depois da pergunta ${g.qIndex + 1} de ${g.total}</p>
  <div class="rank">${top.map((p, i) => `<div class="row" style="animation-delay:${i * 0.08}s"><span class="p">${p.pos}º</span><span class="nm">${esc(p.name)}</span><span class="sc">${fmt(p.score)}</span></div>`).join("") || `<p class="muted">Sem estudantes.</p>`}</div>${foot}`;
  document.getElementById("nx").onclick = () => last ? fb.updateGame(H.pin, { state: "podium" }) : startQuestion(g.qIndex + 1);
}
function podiumHtml(list) {
  const r = ranked(list);
  const at = (n) => r[n] ? `<div class="who">${esc(r[n].name)}</div><div class="pts">${fmt(r[n].score)} pts${r[n].hits !== undefined ? ` • ${r[n].hits} acertos` : ""}</div>` : `<div class="who">—</div><div class="pts">&nbsp;</div>`;
  return `<div class="podium"><div class="step s2">${at(1)}<div class="blk">2º</div></div><div class="step s1">${at(0)}<div class="blk">1º</div></div><div class="step s3">${at(2)}<div class="blk">3º</div></div></div>`;
}
function hostPodium() {
  const r = ranked(H.players);
  store.del("quiz_host_pin");
  $app.innerHTML = `${header(`<button class="btn ghost small" id="csv">Baixar resultado (CSV)</button><button class="btn small" id="nw">Nova partida</button>`)}
  <h1 style="text-align:center">Pódio</h1><p class="muted" style="text-align:center;margin-top:0">Os 3 melhores colocados</p>
  ${podiumHtml(H.players)}
  <details style="max-width:780px;margin:22px auto 0;width:100%"><summary class="btn ghost small" style="display:inline-flex;align-items:center">Ver classificação completa (${r.length})</summary>
  <div class="rank" style="margin-top:12px">${r.map((p) => `<div class="row" style="font-size:17px"><span class="p">${p.pos}º</span><span class="nm">${esc(p.name)}</span><span class="sc">${fmt(p.score)} • ${p.hits || 0}/${H.game.total}</span></div>`).join("")}</div></details>${foot}`;
  confetti();
  document.getElementById("nw").onclick = () => hostSetup();
  document.getElementById("csv").onclick = () => {
    const lines = [["Posição", "Apelido", "Pontos", "Acertos", "Perguntas"].join(";")]
      .concat(r.map((p) => [p.pos, '"' + String(p.name).replace(/"/g, '""') + '"', p.score || 0, p.hits || 0, H.game.total].join(";")));
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `quiz-${H.pin}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
}

// =====================================================================
// ESTUDANTE
// =====================================================================
const P = { uid: null, pin: null, game: null, me: null, ans: {}, un: [], tick: null, view: "", podium: null };

async function player() {
  $app.classList.add("player");
  let u;
  try { u = await fb.ensureAnon(); } catch (e) { return joinScreen(msgErro(e)); }
  P.uid = u.uid;
  try { offset = await fb.serverOffset(u.uid); } catch { offset = 0; }
  const saved = store.get("quiz_player");
  if (saved && saved.pin) {
    const [g, me] = await Promise.all([fb.getGame(saved.pin).catch(() => null), fb.getPlayer(saved.pin, P.uid).catch(() => null)]);
    if (g && me && g.state !== "podium") return playerGame(saved.pin);
  }
  joinScreen();
}
function joinScreen(err = "") {
  pCleanup();
  const pin = new URLSearchParams(location.search).get("pin") || "";
  $app.innerHTML = `<div class="center"><div class="badge"><img src="logo-eteadc.png" alt="ETE Antônio Dourado Cavalcanti"></div>
    <h1>Quiz de Design Gráfico</h1><p class="muted">ETE Antônio Dourado Cavalcanti • 2º TDG</p>
    <form class="panel stack" id="f" novalidate>
      <label for="pin" class="muted" style="margin:0">PIN da partida</label>
      <input id="pin" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="000000" value="${esc(pin.replace(/\D/g, "").slice(0, 6))}">
      <label for="nm" class="muted" style="margin:0">Seu apelido</label>
      <input id="nm" maxlength="20" autocomplete="off" placeholder="Como quer aparecer no telão">
      ${err ? `<div class="err">${esc(err)}</div>` : ""}
      <button class="btn" type="submit">Entrar</button>
    </form><p class="muted" style="font-size:14px">Seu apelido aparece no telão e no ranking da turma.</p></div>${foot}`;
  const f = document.getElementById("f");
  (pin ? document.getElementById("nm") : document.getElementById("pin")).focus();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const pinV = document.getElementById("pin").value.replace(/\D/g, "");
    const name = document.getElementById("nm").value.replace(/\s+/g, " ").trim();
    if (pinV.length !== 6) return joinScreen("O PIN tem 6 números.");
    if (!name) return joinScreen("Digite um apelido.");
    f.querySelector("button").disabled = true;
    try {
      const g = await fb.getGame(pinV);
      if (!g) return joinScreen("PIN não encontrado. Confira o número no telão.");
      if (g.state === "podium") return joinScreen("Esta partida já terminou.");
      const already = await fb.getPlayer(pinV, P.uid);
      if (!already) {
        const ps = await fb.listPlayers(pinV);
        if (ps.length >= MAX_JOGADORES) return joinScreen(`A partida está cheia (${MAX_JOGADORES} estudantes).`);
        await fb.joinGame(pinV, P.uid, name.slice(0, 20));
      }
      store.set("quiz_player", { pin: pinV });
      playerGame(pinV);
    } catch (e) { joinScreen(msgErro(e)); }
  };
}
function pCleanup() { P.un.forEach((f) => f && f()); P.un = []; clearInterval(P.tick); P.tick = null; P.view = ""; }
function playerGame(pin) {
  pCleanup();
  P.pin = pin; P.game = null; P.me = null; P.podium = null;
  P.ans = store.get("quiz_ans_" + pin) || {};
  let seenMe = false;
  P.un.push(fb.watchGame(pin, (g) => {
    if (!g) { store.del("quiz_player"); return joinScreen("A partida foi encerrada pelo professor."); }
    P.game = g; renderPlayer();
  }));
  P.un.push(fb.watchPlayer(pin, P.uid, (me) => {
    if (!me) { if (seenMe) { store.del("quiz_player"); joinScreen("Você saiu da partida. Entre de novo com outro apelido."); } return; }
    seenMe = true; P.me = me; renderPlayer(true);
  }));
  P.tick = setInterval(playerTick, 250);
}
function pTop() {
  const me = P.me;
  return `<div class="top">${LOGO}<div class="t">${esc(me ? me.name : "")}<small>${fmt(me ? me.score : 0)} pontos</small></div><div class="r"><span class="pill">PIN ${esc(P.pin)}</span></div></div>`;
}
function renderPlayer(meOnly) {
  const g = P.game; if (!g) return;
  let sub = g.state;
  if (g.state === "question") sub += P.ans[g.qIndex] !== undefined ? ":done" : (remaining() <= 0 ? ":late" : ":open");
  if (g.state === "reveal") sub += P.me && P.me.last && P.me.last.q === g.qIndex ? ":ok" : ":wait";
  const key = sub + ":" + g.qIndex + (meOnly && (g.state === "lobby" || g.state === "ranking") ? ":" + (P.me && P.me.score) + ":" + (P.me && P.me.rank) : "");
  if (P.view === key) return;
  P.view = key;
  ({ lobby: pLobby, question: pQuestion, reveal: pReveal, ranking: pRanking, podium: pPodium }[g.state] || pLobby)();
}
function remaining() { const g = P.game; if (!g || !g.q) return 0; return Math.max(0, (g.qStart || now()) + g.q.tempo * 1000 - now()); }
function playerTick() {
  const g = P.game; if (!g || g.state !== "question") return;
  const el = document.getElementById("ptm"); if (el) el.textContent = Math.ceil(remaining() / 1000) + "s";
  if (P.ans[g.qIndex] === undefined && remaining() <= 0) renderPlayer();
}
function pLobby() {
  $app.innerHTML = `${pTop()}<div class="center"><div class="big">Você está dentro!</div>${dots}
    <p style="font-size:20px">Procure <b>${esc(P.me ? P.me.name : "seu nome")}</b> no telão.<br>A partida começa quando o professor iniciar.</p></div>${foot}`;
}
function pQuestion() {
  const g = P.game, i = g.qIndex, mine = P.ans[i];
  if (mine !== undefined) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="opt o${mine}" style="justify-content:center;font-size:28px">${shape(mine)}<span class="lt">${L[mine]}</span></div>
      <div class="big" style="margin-top:18px">Resposta enviada!</div>${dots}<p>Aguarde o fim do tempo.</p></div>${foot}`;
    return;
  }
  if (remaining() <= 0) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="big">Tempo esgotado</div>${dots}<p>Aguarde a resposta no telão.</p></div>${foot}`;
    return;
  }
  $app.innerHTML = `${pTop()}<div class="qhead"><span class="pill">${i + 1}/${g.total}</span><span class="pill lv-${esc(g.q.nivel)}">${esc(g.q.nivel)}</span><span class="pill" style="margin-left:auto;background:var(--orange);color:var(--ink)" id="ptm">${Math.ceil(remaining() / 1000)}s</span></div>
    <div class="panel"><div class="qtext">${esc(g.q.enunciado)}</div></div>
    <div class="pbtns">${g.q.alternativas.map((a, k) => `<button class="opt o${k}" data-k="${k}">${shape(k)}<span class="lt">${L[k]}</span><span>${esc(a)}</span></button>`).join("")}</div>${foot}`;
  $app.querySelectorAll(".pbtns .opt").forEach((b) => b.onclick = async () => {
    const k = +b.dataset.k;
    if (P.ans[i] !== undefined) return;
    P.ans[i] = k; store.set("quiz_ans_" + P.pin, P.ans); renderPlayer();
    try { await fb.sendAnswer(P.pin, P.uid, i, k); }
    catch (e) {
      delete P.ans[i]; store.set("quiz_ans_" + P.pin, P.ans);
      P.view = ""; renderPlayer();
      const box = document.createElement("div"); box.className = "err"; box.style.marginTop = "12px";
      box.textContent = remaining() > 0 ? "Não foi possível enviar. Toque de novo." : "O tempo acabou antes do envio.";
      $app.querySelector(".center,.pbtns")?.after(box);
    }
  });
}
function pReveal() {
  const g = P.game, me = P.me;
  if (!me || !me.last || me.last.q !== g.qIndex) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="big">Calculando…</div>${dots}</div>${foot}`;
    return;
  }
  const c = g.reveal ? g.reveal.correta : null;
  const cls = me.last.choice === null ? "none" : (me.last.correct ? "ok" : "no");
  const title = cls === "ok" ? "Acertou!" : (cls === "no" ? "Errou" : "Sem resposta");
  $app.innerHTML = `${pTop()}<div class="center"><div class="result ${cls}"><div class="big">${title}</div>
    <div class="pts">${cls === "ok" ? "+" + fmt(me.last.points) + " pontos" : (c !== null ? "A correta era a " + L[c] : "")}</div></div>
    <div class="me">Você está em <b>${me.rank || "-"}º lugar</b> com <b>${fmt(me.score)}</b> pontos.</div></div>${foot}`;
}
function pRanking() {
  const me = P.me;
  $app.innerHTML = `${pTop()}<div class="center"><div class="big">${me && me.rank ? me.rank + "º lugar" : "Ranking"}</div>
    <p style="font-size:20px">${fmt(me ? me.score : 0)} pontos • ${me && me.hits ? me.hits : 0} ${me && me.hits === 1 ? "acerto" : "acertos"}</p>${dots}<p class="muted">Olhe o telão. A próxima pergunta já vem!</p></div>${foot}`;
}
async function pPodium() {
  store.del("quiz_player"); store.del("quiz_ans_" + P.pin);
  $app.innerHTML = `${pTop()}<div class="center"><div class="big">Fim de jogo!</div>${dots}</div>${foot}`;
  let list = [];
  try { list = await fb.listPlayers(P.pin); } catch { }
  const r = ranked(list), mine = r.find((p) => p.uid === P.uid);
  $app.innerHTML = `${pTop()}<h1 style="text-align:center">Pódio</h1>${podiumHtml(list)}
    <div class="me" style="margin-top:20px">${mine ? (mine.pos <= 3 ? `<b>Parabéns, você ficou em ${mine.pos}º lugar</b>` : `Você terminou em <b>${mine.pos}º lugar</b>`) + `, com ${fmt(mine.score)} pontos e ${mine.hits || 0} ${mine.hits === 1 ? "acerto" : "acertos"}.` : ""}</div>
    <div style="text-align:center;margin-top:16px"><button class="btn ghost small" id="again">Sair</button></div>${foot}`;
  if (mine && mine.pos <= 3) confetti();
  document.getElementById("again").onclick = () => { pCleanup(); location.href = location.pathname; };
}

// ---------------------------------------------------------------------
(async () => {
  if (!firebaseConfig.apiKey || firebaseConfig.apiKey === "COLE_AQUI") {
    $app.innerHTML = `<div class="center"><div class="badge"><img src="logo-eteadc.png" alt="ETE Antônio Dourado Cavalcanti"></div><div class="panel stack"><h2>Quiz ainda não configurado</h2><p>Falta colar os dados do projeto Firebase no arquivo <b>config.js</b>.</p></div></div>${foot}`;
    return;
  }
  fb = await import("./fb.js?v=20261202b");
  window.addEventListener("hashchange", () => location.reload());
  return (location.hash === "#professor" ? host : player)();
})().catch((e) => {
  $app.innerHTML = `<div class="center"><div class="panel"><h2>Não foi possível abrir o quiz</h2><p>${esc(msgErro(e))}</p></div></div>`;
});
