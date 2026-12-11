// Quiz ETEADC — telas do professor (#professor) e do estudante (padrão)
import { PROFESSOR_EMAILS, MAX_JOGADORES, firebaseConfig } from "./config.js?v=20261211b";
let fb;

const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const L = "ABCDE";
const LV = ["Fácil", "Intermediário", "Difícil"];
const LV_PLURAL = { "Fácil": "fáceis", "Intermediário": "intermediárias", "Difícil": "difíceis" };
const DEF_T = { "Fácil": 20, "Intermediário": 30, "Difícil": 60 };
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
let offset = 0;
const now = () => Date.now() + offset;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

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
const header = (right = "", sub = "Quiz de Design Gráfico") => `<div class="top">${LOGO}<div class="t">ETE Antônio Dourado Cavalcanti<small>${esc(sub)}</small></div><div class="r">${right}</div></div>`;
const foot = '<div class="foot">Técnico em Design Gráfico • Prof. Arthur Lima</div>';
const dots = '<div class="wait" aria-hidden="true"><i></i><i></i><i></i></div>';
const msgErro = (e) => {
  const c = e && e.code ? String(e.code) : "";
  if (c.includes("permission")) return "Sem permissão. Confira o e-mail autorizado e as regras do Firestore.";
  if (c.includes("unavailable") || c.includes("network")) return "Sem conexão com o servidor. Verifique a internet.";
  if (c.includes("popup-closed")) return "A janela do Google foi fechada antes de terminar o login.";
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
function shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// =====================================================================
// PROFESSOR
// =====================================================================
const H = { user: null, salas: [], qs: [], qById: {}, sala: null, sel: new Set(), pin: null, game: null, players: [], answers: [], un: [], unA: null, view: "", revealing: -1, tick: null, saveT: null };

async function host() {
  document.title = "Quiz ETEADC – Professor";
  const u = await fb.waitUser();
  if (u && !u.isAnonymous && PROFESSOR_EMAILS.includes(u.email)) return hostReady(u);
  hostLogin(u && !u.isAnonymous ? `O e-mail ${u.email} não está autorizado.` : "");
}
function hostLogin(err) {
  $app.innerHTML = `<div class="center"><div class="badge"><img src="logo-eteadc.png" alt="ETE Antônio Dourado Cavalcanti"></div>
    <div class="panel stack"><h1>Painel do professor</h1><p class="muted">Entre com a conta Google cadastrada para criar salas e partidas.</p>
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
  $app.innerHTML = `<div class="center"><h2>Carregando suas salas…</h2>${dots}</div>`;
  try { offset = await fb.serverOffset(u.uid); } catch { offset = 0; }
  await loadBank();
  await migrateOrphans();
  const saved = store.get("quiz_host_pin");
  let resume = null;
  if (saved) {
    const g = await fb.getGame(saved).catch(() => null);
    if (g && g.hostUid === u.uid && g.state !== "podium") resume = saved; else store.del("quiz_host_pin");
  }
  hostHome("", resume);
}
async function loadBank() {
  H.bankErr = "";
  let docs = [];
  try { docs = await fb.loadQuestions(); } catch (e) { H.bankErr = msgErro(e); }
  H.salas = docs.filter((d) => d.tipo === "sala").sort((a, b) => (a.criadaEm || 0) - (b.criadaEm || 0));
  H.qs = docs.filter((d) => d.tipo !== "sala").sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  H.qById = Object.fromEntries(H.qs.map((q) => [q.id, q]));
}
function newSala(nome) {
  return { id: "sala_" + rid(), tipo: "sala", nome, tempos: { ...DEF_T }, protecao: "imagem", bloquearSaida: true, embaralhar: false, selecao: null, criadaEm: Date.now() };
}
// Perguntas importadas antes das salas existirem vão para uma sala só delas
async function migrateOrphans() {
  const orphans = H.qs.filter((q) => !q.sala);
  if (!orphans.length) return;
  try {
    const sala = newSala("Revisão – Computação Gráfica Editorial");
    await fb.importQuestions([sala, ...orphans.map((q) => ({ ...q, tipo: "pergunta", sala: sala.id }))]);
    await loadBank();
  } catch (e) { H.bankErr = msgErro(e); }
}
const roomQs = (salaId) => H.qs.filter((q) => q.sala === salaId);
const countLv = (list, lv) => list.filter((q) => q.nivel === lv).length;
function cleanup() {
  clearTimeout(H.saveT); if (H.flush) H.flush();
  H.un.forEach((f) => f && f()); H.un = [];
  if (H.unA) { H.unA(); H.unA = null; }
  clearInterval(H.tick); H.tick = null; H.view = "";
}

// ---------- Minhas salas ----------
function hostHome(msg = "", resumePin = null) {
  cleanup(); H.sala = null;
  $app.innerHTML = `${header(`<button class="btn ghost small" id="out">Sair</button>`, "Painel do professor")}
  <h1>Minhas salas</h1>
  <p class="muted" style="margin-top:0">Cada sala tem o próprio banco de perguntas e as próprias configurações.</p>
  ${H.bankErr ? `<div class="err">${esc(H.bankErr)}</div>` : ""}${msg ? `<div class="err">${esc(msg)}</div>` : ""}
  ${resumePin ? `<div class="sec row2"><b>Há uma partida em andamento (PIN ${esc(resumePin)}).</b><button class="btn small" id="res">Retomar partida</button></div>` : ""}
  <div class="grid">
    ${H.salas.map((s) => { const qs = roomQs(s.id); return `<div class="card"><h3>${esc(s.nome)}</h3>
      <p class="muted" style="margin:0">${qs.length} perguntas • ${LV.map((l) => `${countLv(qs, l)} ${LV_PLURAL[l]}`).join(", ")}</p>
      <button class="btn small" data-open="${esc(s.id)}">Abrir sala</button></div>`; }).join("")}
    <form class="card" id="nova"><h3>Nova sala</h3><label class="muted" for="nn" style="margin:0">Nome da sala (turma, disciplina ou tema)</label>
      <input type="text" id="nn" maxlength="60" placeholder="Ex.: 2º TDG A – Diagramação"><button class="btn small" type="submit">Criar sala</button></form>
  </div>${foot}`;
  document.getElementById("out").onclick = async () => { await fb.logout(); location.reload(); };
  if (resumePin) document.getElementById("res").onclick = () => hostGame(resumePin);
  $app.querySelectorAll("[data-open]").forEach((b) => b.onclick = () => hostSala(b.dataset.open));
  document.getElementById("nova").onsubmit = async (ev) => {
    ev.preventDefault();
    const nome = document.getElementById("nn").value.trim();
    if (!nome) return document.getElementById("nn").focus();
    const s = newSala(nome);
    try { await fb.importQuestions([s]); await loadBank(); hostSala(s.id); } catch (e) { hostHome(msgErro(e)); }
  };
}

// ---------- Uma sala ----------
function hostSala(salaId, msg = "") {
  cleanup();
  const s = H.salas.find((x) => x.id === salaId);
  if (!s) return hostHome("Sala não encontrada.");
  H.sala = s;
  const qs = roomQs(s.id);
  const valid = new Set(qs.map((q) => q.id));
  H.sel = new Set(Array.isArray(s.selecao) ? s.selecao.filter((id) => valid.has(id)) : qs.map((q) => q.id));
  const t = { ...DEF_T, ...(s.tempos || {}) };
  $app.innerHTML = `${header(`<button class="btn ghost small" id="back">← Minhas salas</button>`, "Painel do professor")}
  <div class="row2" style="margin-bottom:12px"><h1 style="margin:0;flex:1 1 auto">${esc(s.nome)}</h1>
    <button class="mini" id="ren">Renomear</button><button class="mini danger" id="delsala">Excluir sala</button></div>
  ${msg ? `<div class="err" style="margin-bottom:12px">${esc(msg)}</div>` : ""}
  <div class="cols">
    <section class="sec"><h2>Tempo para responder</h2>
      <p class="muted" style="margin-top:0">Segundos por pergunta, conforme o nível. Vale para as próximas partidas desta sala.</p>
      <div class="row2">${LV.map((l) => `<label class="tfield">${l}<input type="number" min="5" max="600" step="5" inputmode="numeric" data-t="${l}" value="${Number(t[l])}"></label>`).join("")}</div>
      <p class="muted small" id="tmsg" aria-live="polite"></p></section>
    <section class="sec"><h2>Segurança no celular dos alunos</h2>
      <label class="chk"><input type="radio" name="prot" value="imagem" ${s.protecao !== "telao" ? "checked" : ""}><span><b>Pergunta como imagem</b><br><span class="muted">O texto aparece no celular, mas não dá para selecionar, copiar nem traduzir.</span></span></label>
      <label class="chk"><input type="radio" name="prot" value="telao" ${s.protecao === "telao" ? "checked" : ""}><span><b>Pergunta só no telão</b><br><span class="muted">O celular mostra apenas as letras coloridas; o texto nem chega ao aparelho.</span></span></label>
      <label class="chk"><input type="checkbox" id="blq" ${s.bloquearSaida !== false ? "checked" : ""}><span><b>Bloquear a resposta de quem sair da tela</b><br><span class="muted">Se o aluno trocar de app ou de aba durante a pergunta, ele perde aquela pergunta.</span></span></label>
      <label class="chk"><input type="checkbox" id="emb" ${s.embaralhar ? "checked" : ""}><span><b>Embaralhar a ordem das perguntas</b></span></label></section>
  </div>
  <section class="sec"><div class="row2" style="margin-bottom:6px"><h2 style="margin:0;flex:1 1 auto">Perguntas da sala (${qs.length})</h2>
      <button class="mini" id="addq">+ Nova pergunta</button>
      <label class="mini file">Importar .json<input type="file" id="imp" accept=".json,application/json"></label></div>
    <p class="muted small" id="impmsg" style="margin:0 0 8px"></p>
    ${qs.length ? `<div class="row2 small" style="margin-bottom:6px"><span class="muted">Marcar:</span>
      <button class="mini" data-pick="all">Todas</button>${LV.map((l) => `<button class="mini" data-pick="${l}">${l[0].toUpperCase() + LV_PLURAL[l].slice(1)}</button>`).join("")}<button class="mini" data-pick="none">Nenhuma</button></div>
      <div class="qlist">${qs.map((q, i) => `<div class="ql">
        <input type="checkbox" data-q="${esc(q.id)}" aria-label="Incluir a pergunta ${i + 1}" ${H.sel.has(q.id) ? "checked" : ""}>
        <span class="pill lv-${esc(q.nivel)}">${i + 1} • ${esc(q.nivel)}</span>
        <span class="tx">${esc(q.enunciado)}</span>
        <span class="acts"><span class="muted small" title="Resposta correta">${L[q.correta] || "?"}</span><button class="mini" data-ed="${esc(q.id)}">Editar</button><button class="mini danger" data-del="${esc(q.id)}" aria-label="Excluir pergunta ${i + 1}">Excluir</button></span>
      </div>`).join("")}</div>`
      : `<p>Esta sala ainda não tem perguntas. Clique em <b>+ Nova pergunta</b> ou em <b>Importar .json</b>.</p>`}
  </section>
  <div class="bar"><span id="selinfo"></span><button class="btn" id="new">Criar partida</button></div>${foot}`;

  const saveSala = (patch, info) => {
    Object.assign(s, patch);
    fb.updateQuestionDoc(s.id, patch).then(() => { if (info) { const el = document.getElementById("tmsg"); if (el) el.textContent = info; } })
      .catch((e) => { const el = document.getElementById("tmsg"); if (el) el.textContent = "Não foi possível salvar: " + msgErro(e); });
  };
  const selInfo = () => {
    const chosen = qs.filter((q) => H.sel.has(q.id));
    const secs = chosen.reduce((a, q) => a + (Number(t[q.nivel]) || 30) + 12, 0);
    document.getElementById("selinfo").innerHTML = `<b>${chosen.length}</b> de ${qs.length} perguntas selecionadas${chosen.length ? ` • cerca de ${Math.max(1, Math.round(secs / 60))} min` : ""}`;
    document.getElementById("new").disabled = !chosen.length;
  };
  const saveSel = () => {
    s.selecao = [...H.sel];
    clearTimeout(H.saveT);
    H.flush = () => { H.flush = null; fb.updateQuestionDoc(s.id, { selecao: s.selecao }).catch(() => { }); };
    H.saveT = setTimeout(() => H.flush && H.flush(), 500);
  };
  selInfo();

  document.getElementById("back").onclick = () => hostHome();
  document.getElementById("ren").onclick = async () => {
    const nome = prompt("Novo nome da sala:", s.nome);
    if (nome && nome.trim()) { saveSala({ nome: nome.trim().slice(0, 60) }); hostSala(s.id); }
  };
  document.getElementById("delsala").onclick = async () => {
    if (!confirm(`Excluir a sala “${s.nome}” e as ${qs.length} perguntas dela? Isso não pode ser desfeito.`)) return;
    try { await fb.deleteQuestionDocs([...qs.map((q) => q.id), s.id]); await loadBank(); hostHome(); } catch (e) { hostSala(s.id, msgErro(e)); }
  };
  $app.querySelectorAll("[data-t]").forEach((inp) => inp.onchange = () => {
    let v = Math.round(Number(inp.value)); if (!Number.isFinite(v)) v = DEF_T[inp.dataset.t];
    v = Math.min(600, Math.max(5, v)); inp.value = v; t[inp.dataset.t] = v;
    saveSala({ tempos: { ...t } }, "Tempos salvos."); selInfo();
  });
  $app.querySelectorAll('input[name="prot"]').forEach((r) => r.onchange = () => saveSala({ protecao: r.value }, ""));
  document.getElementById("blq").onchange = (e) => saveSala({ bloquearSaida: e.target.checked });
  document.getElementById("emb").onchange = (e) => saveSala({ embaralhar: e.target.checked });
  $app.querySelectorAll("[data-q]").forEach((c) => c.onchange = () => { c.checked ? H.sel.add(c.dataset.q) : H.sel.delete(c.dataset.q); selInfo(); saveSel(); });
  $app.querySelectorAll("[data-pick]").forEach((b) => b.onclick = () => {
    const p = b.dataset.pick;
    if (p === "all") qs.forEach((q) => H.sel.add(q.id));
    else if (p === "none") H.sel.clear();
    else qs.forEach((q) => { if (q.nivel === p) H.sel.add(q.id); });
    $app.querySelectorAll("[data-q]").forEach((c) => c.checked = H.sel.has(c.dataset.q));
    selInfo(); saveSel();
  });
  document.getElementById("addq").onclick = () => editQuestion(s, null);
  $app.querySelectorAll("[data-ed]").forEach((b) => b.onclick = () => editQuestion(s, H.qById[b.dataset.ed]));
  $app.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
    const q = H.qById[b.dataset.del];
    if (!confirm(`Excluir esta pergunta?\n\n“${q.enunciado.slice(0, 120)}…”`)) return;
    try { await fb.deleteQuestionDocs([q.id]); H.sel.delete(q.id); await loadBank(); hostSala(s.id); } catch (e) { hostSala(s.id, msgErro(e)); }
  });
  document.getElementById("imp").onchange = (ev) => importFile(ev, s);
  document.getElementById("new").onclick = (ev) => createGame(ev, s, qs.filter((q) => H.sel.has(q.id)), t);
}
async function importFile(ev, s) {
  const f = ev.target.files[0]; const out = document.getElementById("impmsg");
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const list = Array.isArray(data) ? data : data.perguntas;
    if (!Array.isArray(list) || !list.length) throw new Error("O arquivo não tem a lista 'perguntas'.");
    const base = roomQs(s.id).reduce((m, q) => Math.max(m, q.ordem || 0), 0);
    const docs = list.map((q, i) => {
      if (!q.enunciado || !Array.isArray(q.alternativas) || q.alternativas.length !== 5) throw new Error(`Pergunta ${i + 1}: precisa de enunciado e 5 alternativas.`);
      if (!(Number.isInteger(q.correta) && q.correta >= 0 && q.correta <= 4)) throw new Error(`Pergunta ${i + 1}: 'correta' deve ser de 0 (A) a 4 (E).`);
      return {
        id: `${s.id}_${q.id || rid() + i}`, tipo: "pergunta", sala: s.id, ordem: base + (q.ordem ?? i + 1),
        nivel: LV.includes(q.nivel) ? q.nivel : "Fácil", enunciado: String(q.enunciado), alternativas: q.alternativas.map(String),
        correta: q.correta, justificativa: String(q.justificativa || ""), fonte: String(q.fonte || "")
      };
    });
    out.textContent = "Enviando…";
    await fb.importQuestions(docs);
    if (Array.isArray(s.selecao)) { s.selecao = [...new Set([...s.selecao, ...docs.map((d) => d.id)])]; await fb.updateQuestionDoc(s.id, { selecao: s.selecao }); }
    await loadBank();
    hostSala(s.id);
    document.getElementById("impmsg").textContent = `${docs.length} perguntas adicionadas a esta sala.`;
  } catch (e) { out.textContent = "Erro: " + msgErro(e); }
}
function editQuestion(s, q) {
  const isNew = !q;
  q = q || { nivel: "Fácil", enunciado: "", alternativas: ["", "", "", "", ""], correta: 0, justificativa: "", fonte: "" };
  const m = document.createElement("div"); m.className = "modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
  m.innerHTML = `<form class="panel stack" id="qf" novalidate><h2>${isNew ? "Nova pergunta" : "Editar pergunta"}</h2>
    <label class="tfield">Nível<select id="fnv">${LV.map((l) => `<option ${q.nivel === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="tfield">Enunciado<textarea id="fen" rows="5" maxlength="2000">${esc(q.enunciado)}</textarea></label>
    <div class="tfield">Alternativas <span class="muted small">(marque a correta)</span></div>
    ${[0, 1, 2, 3, 4].map((i) => `<div class="alt"><input type="radio" name="fco" value="${i}" ${q.correta === i ? "checked" : ""} aria-label="A alternativa ${L[i]} é a correta"><b>${L[i]}</b><input type="text" data-a="${i}" maxlength="400" value="${esc(q.alternativas[i] || "")}"></div>`).join("")}
    <label class="tfield">Justificativa <span class="muted small">(aparece no telão depois da resposta)</span><textarea id="fju" rows="3" maxlength="1000">${esc(q.justificativa)}</textarea></label>
    <label class="tfield">Fonte<input type="text" id="ffo" maxlength="200" value="${esc(q.fonte)}" placeholder="Ex.: Aula 05, slide 14"></label>
    <div class="err" id="ferr" hidden></div>
    <div class="actions" style="margin-top:4px"><button type="button" class="btn ghost small" id="fcan" style="color:var(--navy);box-shadow:inset 0 0 0 2px #C9D0EA">Cancelar</button><button class="btn small" type="submit">Salvar pergunta</button></div></form>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.querySelector("#fcan").onclick = close;
  m.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  m.querySelector("#fen").focus();
  m.querySelector("#qf").onsubmit = async (ev) => {
    ev.preventDefault();
    const err = m.querySelector("#ferr");
    const alts = [0, 1, 2, 3, 4].map((i) => m.querySelector(`[data-a="${i}"]`).value.trim());
    const en = m.querySelector("#fen").value.trim();
    const co = m.querySelector('input[name="fco"]:checked');
    const fail = (t) => { err.textContent = t; err.hidden = false; };
    if (!en) return fail("Escreva o enunciado.");
    if (alts.some((a) => !a)) return fail("Preencha as 5 alternativas.");
    if (!co) return fail("Marque a alternativa correta.");
    const ordem = isNew ? roomQs(s.id).reduce((mx, x) => Math.max(mx, x.ordem || 0), 0) + 1 : q.ordem;
    const d = { id: isNew ? `${s.id}_${rid()}` : q.id, tipo: "pergunta", sala: s.id, ordem, nivel: m.querySelector("#fnv").value,
      enunciado: en, alternativas: alts, correta: Number(co.value), justificativa: m.querySelector("#fju").value.trim(), fonte: m.querySelector("#ffo").value.trim() };
    try {
      await fb.importQuestions([d]);
      if (isNew) { H.sel.add(d.id); if (Array.isArray(s.selecao)) { s.selecao = [...H.sel]; await fb.updateQuestionDoc(s.id, { selecao: s.selecao }); } }
      close(); await loadBank(); hostSala(s.id);
    } catch (e) { fail(msgErro(e)); }
  };
}
async function createGame(ev, s, chosen, tempos) {
  if (!chosen.length) return;
  ev.target.disabled = true;
  try {
    const order = (s.embaralhar ? shuffle(chosen) : chosen).map((q) => q.id);
    let pin;
    for (let i = 0; i < 8; i++) { pin = String(100000 + Math.floor(Math.random() * 900000)); if (!(await fb.getGame(pin))) break; }
    await fb.createGame(pin, {
      hostUid: H.user.uid, state: "lobby", qIndex: -1, total: order.length, order, sala: s.id, salaNome: s.nome,
      tempos: { ...tempos }, protecao: s.protecao === "telao" ? "telao" : "imagem", bloquearSaida: s.bloquearSaida !== false, createdAt: fb.SERVER_TIME
    });
    store.set("quiz_host_pin", pin);
    hostGame(pin);
  } catch (e) { hostSala(s.id, msgErro(e)); }
}

// ---------- Partida (telão) ----------
function hostGame(pin) {
  cleanup();
  H.pin = pin; H.game = null; H.players = []; H.answers = []; H.revealing = -1;
  H.un.push(fb.watchGame(pin, (g) => {
    if (!g) { store.del("quiz_host_pin"); return hostHome("A partida não foi encontrada."); }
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
  const end = document.getElementById("end"); if (end) end.onclick = endGame;
}
// Encerra a partida a qualquer momento: os celulares saem da sala sozinhos
async function endGame() {
  const g = H.game; if (!g || g.state === "podium") return;
  const msg = g.state === "lobby" ? "Encerrar esta partida antes de começar? Os estudantes que já entraram sairão da sala."
    : "Encerrar o quiz agora? Todos os estudantes sairão da sala automaticamente e o pódio mostrará a classificação até aqui.";
  if (!confirm(msg)) return;
  const feitas = g.state === "lobby" ? 0 : (g.state === "question" ? g.qIndex : g.qIndex + 1);
  try { await fb.updateGame(H.pin, { state: "podium", encerrado: true, feitas }); }
  catch (e) { alert("Não foi possível encerrar: " + msgErro(e)); }
}
function joinUrl() { return location.origin + location.pathname + "?pin=" + H.pin; }
const gameSub = () => H.game && H.game.salaNome ? H.game.salaNome : "Quiz de Design Gráfico";
function hostLobby() {
  const g = H.game, url = joinUrl(), tp = { ...DEF_T, ...(g.tempos || {}) };
  $app.innerHTML = `${header(`<button class="btn ghost small" id="end">Encerrar quiz</button><button class="btn ghost small" id="back">Voltar à sala</button>`, gameSub())}
  <div class="lobby"><div class="panel pinbox"><div class="lbl">Entre pelo celular em</div>
    <div class="url">${esc(location.host + location.pathname)}</div>
    <div class="lbl" style="margin-top:10px">e digite o PIN</div><div class="pin">${esc(H.pin)}</div><div id="qr"></div>
    <p class="muted small" style="margin:10px 0 0">${g.total} perguntas • ${LV.map((l) => `${l} ${tp[l]}s`).join(" • ")}<br>${g.protecao === "telao" ? "Pergunta só no telão" : "Pergunta como imagem no celular"}${g.bloquearSaida ? " • Sair da tela bloqueia a resposta" : ""}</p></div>
    <div><div class="count"><span id="cnt"></span><span class="r" style="margin-left:auto"><button class="btn" id="go">Começar</button></span></div>
    <p class="muted" style="margin:0 0 10px">Toque num nome para remover o estudante.</p><div class="chips" id="chips"></div></div></div>${foot}`;
  document.getElementById("back").onclick = () => { const s = H.salas.find((x) => x.id === g.sala); s ? hostSala(s.id) : hostHome("", H.pin); };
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
  c.classList.toggle("compact", ps.length > 40);
  c.innerHTML = ps.length ? ps.map((p) => `<button class="chip" data-u="${esc(p.uid)}" title="Remover">${esc(p.name)}</button>`).join("")
    : `<p class="muted">Aguardando estudantes…</p>`;
  c.querySelectorAll(".chip").forEach((b) => b.onclick = async () => {
    const p = H.players.find((x) => x.uid === b.dataset.u);
    if (p && confirm(`Remover “${p.name}” da partida?`)) fb.removePlayer(H.pin, p.uid).catch(() => { });
  });
}
const curQ = () => { const g = H.game; return g ? H.qById[g.order[g.qIndex]] : null; };
async function startQuestion(i) {
  const g = H.game, q = H.qById[g.order[i]];
  if (!q) return hostHome("Uma pergunta desta partida foi excluída do banco.");
  const tempo = Math.round(Number((g.tempos || DEF_T)[q.nivel]) || 30);
  const pub = g.protecao === "telao" ? { nivel: q.nivel, tempo, telao: true } : { nivel: q.nivel, tempo, enunciado: q.enunciado, alternativas: q.alternativas };
  await fb.updateGame(H.pin, { state: "question", qIndex: i, qStart: fb.SERVER_TIME, reveal: null, q: pub });
}
const optsHtml = (alts, extra = () => "") => `<div class="opts">${alts.map((a, i) =>
  `<div class="opt o${i}" data-i="${i}">${shape(i)}<span class="lt">${L[i]}</span><span>${esc(a)}</span>${extra(i)}</div>`).join("")}</div>`;
function qHeader(g, right) {
  return `<div class="qhead"><span class="pill">Pergunta ${g.qIndex + 1} de ${g.total}</span><span class="pill lv-${esc(g.q.nivel)}">${esc(g.q.nivel)}</span>${right}</div>`;
}
const stage = (q, opts) => {
  const long = q.enunciado.length > 320;
  return `<div class="stage ${long ? "split" : ""}"><div class="panel"><div class="qtext ${long ? "long" : ""}">${esc(q.enunciado)}</div></div>${opts}</div>`;
};
function hostQuestion() {
  const g = H.game, q = curQ();
  if (!q) return hostHome("Uma pergunta desta partida foi excluída do banco.");
  $app.innerHTML = `${header(`<span class="pill" id="ans">0 respostas</span><button class="btn ghost small" id="end">Encerrar quiz</button><button class="btn small" id="skip">Encerrar tempo</button>`, gameSub())}
  ${qHeader(g, `<div class="timer" id="tm"><span id="tms">${g.q.tempo}</span></div>`)}
  ${stage(q, optsHtml(q.alternativas))}${foot}`;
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
  const i = g.qIndex, q = curQ(), dur = g.q.tempo * 1000;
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
  const g = H.game, r = g.reveal, q = curQ(); if (!r || !q) return;
  const tot = Math.max(1, r.counts.reduce((a, b) => a + b, 0));
  $app.innerHTML = `${header(`<button class="btn ghost small" id="end">Encerrar quiz</button><button class="btn small" id="nx">Ver ranking</button>`, gameSub())}
  ${qHeader(g, `<span class="pill" style="margin-left:auto">${r.counts[r.correta]} de ${H.players.length} acertaram</span>`)}
  ${stage(q, optsHtml(q.alternativas, (i) => `<span class="n">${i === r.correta ? CHECK : ""} ${r.counts[i]}</span>`))}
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
  $app.innerHTML = `${header(`${last ? "" : `<button class="btn ghost small" id="end">Encerrar quiz</button>`}<button class="btn small" id="nx">${last ? "Ver pódio" : "Próxima pergunta"}</button>`, gameSub())}
  <h1 style="text-align:center">Ranking</h1><p class="muted" style="text-align:center;margin-top:0">Depois da pergunta ${g.qIndex + 1} de ${g.total}</p>
  <div class="rank">${top.map((p, i) => `<div class="row" style="animation-delay:${i * 0.08}s"><span class="p">${p.pos}º</span><span class="nm">${esc(p.name)}</span><span class="sc">${fmt(p.score)}</span></div>`).join("") || `<p class="muted">Sem estudantes.</p>`}</div>${foot}`;
  document.getElementById("nx").onclick = () => last ? fb.updateGame(H.pin, { state: "podium" }) : startQuestion(g.qIndex + 1);
}
function podiumHtml(list) {
  const r = ranked(list);
  const at = (n) => r[n] ? `<div class="who">${esc(r[n].name)}</div><div class="pts">${fmt(r[n].score)} pts${r[n].hits !== undefined ? ` • ${r[n].hits} ${r[n].hits === 1 ? "acerto" : "acertos"}` : ""}</div>` : `<div class="who">—</div><div class="pts">&nbsp;</div>`;
  return `<div class="podium"><div class="step s2">${at(1)}<div class="blk">2º</div></div><div class="step s1">${at(0)}<div class="blk">1º</div></div><div class="step s3">${at(2)}<div class="blk">3º</div></div></div>`;
}
function hostPodium() {
  const r = ranked(H.players), g = H.game;
  store.del("quiz_host_pin");
  const enc = !!g.encerrado, nPerg = enc ? (g.feitas || 0) : g.total;
  if (enc && nPerg === 0) { const s = H.salas.find((x) => x.id === g.sala); return s ? hostSala(s.id) : hostHome(); }
  $app.innerHTML = `${header(`<button class="btn ghost small" id="csv">Baixar resultado (CSV)</button><button class="btn small" id="nw">Voltar à sala</button>`, gameSub())}
  <h1 style="text-align:center">${enc ? "Quiz encerrado" : "Pódio"}</h1><p class="muted" style="text-align:center;margin-top:0">${enc ? `Encerrado pelo professor depois de ${nPerg} de ${g.total} perguntas • os 3 melhores até aqui` : "Os 3 melhores colocados"}</p>
  ${podiumHtml(H.players)}
  <details style="max-width:780px;margin:22px auto 0;width:100%"><summary class="btn ghost small" style="display:inline-flex;align-items:center">Ver classificação completa (${r.length})</summary>
  <div class="rank" style="margin-top:12px">${r.map((p) => `<div class="row" style="font-size:17px"><span class="p">${p.pos}º</span><span class="nm">${esc(p.name)}</span><span class="sc">${fmt(p.score)} • ${p.hits || 0}/${nPerg}</span></div>`).join("")}</div></details>${foot}`;
  confetti();
  document.getElementById("nw").onclick = () => { const s = H.salas.find((x) => x.id === g.sala); s ? hostSala(s.id) : hostHome(); };
  document.getElementById("csv").onclick = () => {
    const lines = [["Posição", "Apelido", "Pontos", "Acertos", "Perguntas", "Sala"].join(";")]
      .concat(r.map((p) => [p.pos, '"' + String(p.name).replace(/"/g, '""') + '"', p.score || 0, p.hits || 0, nPerg, '"' + String(g.salaNome || "").replace(/"/g, '""') + '"'].join(";")));
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `quiz-${H.pin}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
}

// =====================================================================
// ESTUDANTE
// =====================================================================
const P = { uid: null, pin: null, game: null, me: null, ans: {}, lock: {}, un: [], tick: null, view: "", texts: [], ro: null };

// --- Proteção contra cópia: sem seleção, sem copiar, sem menu, sem tradução ---
function protectPage() {
  document.documentElement.setAttribute("translate", "no");
  document.body.classList.add("noselect");
  const stop = (e) => { if (!(e.target && e.target.closest && e.target.closest("input,textarea"))) e.preventDefault(); };
  ["copy", "cut", "contextmenu", "selectstart", "dragstart"].forEach((t) => document.addEventListener(t, stop, true));
  document.addEventListener("keydown", (e) => {
    const k = (e.key || "").toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ["c", "x", "a", "p", "s", "u"].includes(k) && !(e.target.closest && e.target.closest("input"))) e.preventDefault();
    if (k === "f12") e.preventDefault();
  }, true);
  window.addEventListener("beforeprint", () => { document.body.style.visibility = "hidden"; });
  window.addEventListener("afterprint", () => { document.body.style.visibility = ""; });
}
// Desenha o texto num <canvas>: ele aparece na tela, mas não existe como texto na página
function paintCanvases() {
  const list = $app.querySelectorAll("canvas.ct");
  list.forEach((cv) => {
    const text = P.texts[+cv.dataset.k] || "";
    const w = Math.max(40, Math.floor(cv.parentElement.clientWidth - (+cv.dataset.pad || 0)));
    const size = +cv.dataset.size || 18, lh = Math.round(size * 1.32), dpr = Math.min(3, window.devicePixelRatio || 1);
    const ctx = cv.getContext("2d");
    ctx.font = `800 ${size}px Nunito, system-ui, sans-serif`;
    const lines = [];
    String(text).split("\n").forEach((para) => {
      let line = "";
      para.split(/\s+/).filter(Boolean).forEach((word) => {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > w && line) { lines.push(line); line = word; } else line = test;
      });
      lines.push(line);
    });
    cv.width = w * dpr; cv.height = Math.max(1, lines.length) * lh * dpr + 4 * dpr;
    cv.style.width = w + "px"; cv.style.height = (cv.height / dpr) + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `800 ${size}px Nunito, system-ui, sans-serif`;
    ctx.fillStyle = cv.dataset.color || "#1F2433"; ctx.textBaseline = "top";
    lines.forEach((ln, i) => ctx.fillText(ln, 0, i * lh + 2));
  });
}
function canvasFor(text, opts = {}) {
  const k = P.texts.push(text) - 1;
  return `<canvas class="ct" data-k="${k}" data-size="${opts.size || 18}" data-color="${opts.color || "#1F2433"}" data-pad="${opts.pad || 0}" aria-hidden="true"></canvas>`;
}

async function player() {
  $app.classList.add("player");
  protectPage();
  P.ro = new ResizeObserver(() => paintCanvases()); P.ro.observe($app);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintCanvases);
  const leave = () => lockIfOpen();
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
  window.addEventListener("blur", leave);
  window.addEventListener("pagehide", leave);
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
function lockIfOpen() {
  const g = P.game;
  if (!g || g.state !== "question" || !g.bloquearSaida) return;
  const i = g.qIndex;
  if (P.ans[i] !== undefined || P.lock[i] || remaining() <= 0) return;
  P.lock[i] = true; store.set("quiz_lock_" + P.pin, P.lock);
  P.view = ""; renderPlayer();
}
function joinScreen(err = "") {
  pCleanup();
  const pin = new URLSearchParams(location.search).get("pin") || "";
  $app.innerHTML = `<div class="center"><div class="badge"><img src="logo-eteadc.png" alt="ETE Antônio Dourado Cavalcanti"></div>
    <h1>Quiz de Design Gráfico</h1><p class="muted">ETE Antônio Dourado Cavalcanti</p>
    <form class="panel stack" id="f" novalidate>
      <label for="pin" class="muted" style="margin:0">PIN da partida</label>
      <input id="pin" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="000000" value="${esc(pin.replace(/\D/g, "").slice(0, 6))}">
      <label for="nm" class="muted" style="margin:0">Seu apelido</label>
      <input id="nm" maxlength="20" autocomplete="off" placeholder="Como quer aparecer no telão">
      ${err ? `<div class="err">${esc(err)}</div>` : ""}
      <button class="btn" type="submit">Entrar</button>
    </form><p class="muted" style="font-size:14px">Seu apelido aparece no telão e no ranking. Não saia da tela do quiz durante as perguntas.</p></div>${foot}`;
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
        const n = await fb.countPlayers(pinV);
        if (n >= MAX_JOGADORES) return joinScreen(`A partida está cheia (${MAX_JOGADORES} estudantes).`);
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
  P.pin = pin; P.game = null; P.me = null;
  P.ans = store.get("quiz_ans_" + pin) || {};
  P.lock = store.get("quiz_lock_" + pin) || {};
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
  if (g.state === "question") sub += P.ans[g.qIndex] !== undefined ? ":done" : (P.lock[g.qIndex] ? ":lock" : (remaining() <= 0 ? ":late" : ":open"));
  if (g.state === "reveal") sub += P.me && P.me.last && P.me.last.q === g.qIndex ? ":ok" : ":wait";
  if (g.state === "podium" && g.encerrado) sub += ":end";
  const key = sub + ":" + g.qIndex + (meOnly && (g.state === "lobby" || g.state === "ranking") ? ":" + (P.me && P.me.score) + ":" + (P.me && P.me.rank) : "");
  if (P.view === key) return;
  P.view = key; P.texts = [];
  if (g.state === "podium" && g.encerrado) return pEncerrado();
  ({ lobby: pLobby, question: pQuestion, reveal: pReveal, ranking: pRanking, podium: pPodium }[g.state] || pLobby)();
}
function pEncerrado() {
  const me = P.me, g = P.game, pin = P.pin;
  store.del("quiz_player"); store.del("quiz_ans_" + pin); store.del("quiz_lock_" + pin);
  const top = pTop();
  pCleanup();
  const pos = me && me.rank && (g.feitas || 0) > 0 ? `Você terminou em <b>${me.rank}º lugar</b>, com <b>${fmt(me.score)}</b> pontos.` : "";
  let n = 8;
  $app.innerHTML = `${top}<div class="center"><div class="result none"><div class="big">Quiz encerrado</div>
    <div class="pts" style="font-size:19px">O professor encerrou a partida.</div></div>
    ${pos ? `<div class="me">${pos}</div>` : ""}<p class="muted" id="cd">Voltando para a tela inicial em ${n} s…</p>
    <button class="btn ghost small" id="now">Sair agora</button></div>${foot}`;
  const go = () => { clearInterval(t); location.href = location.pathname; };
  const t = setInterval(() => { n--; const el = document.getElementById("cd"); if (el) el.textContent = `Voltando para a tela inicial em ${n} s…`; if (n <= 0) go(); }, 1000);
  document.getElementById("now").onclick = go;
}
function remaining() { const g = P.game; if (!g || !g.q) return 0; return Math.max(0, (g.qStart || now()) + g.q.tempo * 1000 - now()); }
function playerTick() {
  const g = P.game; if (!g || g.state !== "question") return;
  const el = document.getElementById("ptm"); if (el) el.textContent = Math.ceil(remaining() / 1000) + "s";
  if (P.ans[g.qIndex] === undefined && !P.lock[g.qIndex] && remaining() <= 0) renderPlayer();
}
function pLobby() {
  const g = P.game;
  $app.innerHTML = `${pTop()}<div class="center"><div class="big">Você está dentro!</div>${dots}
    <p style="font-size:20px">Procure <b>${esc(P.me ? P.me.name : "seu nome")}</b> no telão.<br>A partida começa quando o professor iniciar.</p>
    ${g.bloquearSaida ? `<p class="warnbox">Durante as perguntas, <b>não saia desta tela</b>: se trocar de app ou de aba, você perde a pergunta.</p>` : ""}</div>${foot}`;
}
function pQuestion() {
  const g = P.game, i = g.qIndex, mine = P.ans[i];
  if (mine !== undefined) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="opt o${mine}" style="justify-content:center;font-size:28px">${shape(mine)}<span class="lt">${L[mine]}</span></div>
      <div class="big" style="margin-top:18px">Resposta enviada!</div>${dots}<p>Aguarde o fim do tempo.</p></div>${foot}`;
    return;
  }
  if (P.lock[i]) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="result no"><div class="big">Resposta bloqueada</div>
      <div class="pts" style="font-size:19px">Você saiu da tela do quiz durante esta pergunta.</div></div><p>Fique nesta tela para responder a próxima.</p></div>${foot}`;
    return;
  }
  if (remaining() <= 0) {
    $app.innerHTML = `${pTop()}<div class="center"><div class="big">Tempo esgotado</div>${dots}<p>Aguarde a resposta no telão.</p></div>${foot}`;
    return;
  }
  const head = `<div class="qhead"><span class="pill">${i + 1}/${g.total}</span><span class="pill lv-${esc(g.q.nivel)}">${esc(g.q.nivel)}</span><span class="pill" style="margin-left:auto;background:var(--orange);color:var(--ink)" id="ptm">${Math.ceil(remaining() / 1000)}s</span></div>`;
  if (g.q.telao) {
    $app.innerHTML = `${pTop()}${head}<p class="telao">Leia a pergunta no telão e toque na letra.</p>
      <div class="pgrid">${[0, 1, 2, 3, 4].map((k) => `<button class="opt o${k}" data-k="${k}" aria-label="Alternativa ${L[k]}">${shape(k)}<span class="lt">${L[k]}</span></button>`).join("")}</div>${foot}`;
  } else {
    $app.innerHTML = `${pTop()}${head}
      <div class="panel">${canvasFor(g.q.enunciado, { size: 18 })}</div>
      <div class="pbtns">${g.q.alternativas.map((a, k) => `<button class="opt o${k}" data-k="${k}" aria-label="Alternativa ${L[k]}">${shape(k)}<span class="lt">${L[k]}</span><span class="cw">${canvasFor(a, { size: 16, color: k === 2 ? "#1F2433" : "#FFFFFF" })}</span></button>`).join("")}</div>${foot}`;
    paintCanvases();
  }
  $app.querySelectorAll("button.opt[data-k]").forEach((b) => b.onclick = async () => {
    const k = +b.dataset.k;
    if (P.ans[i] !== undefined || P.lock[i]) return;
    P.ans[i] = k; store.set("quiz_ans_" + P.pin, P.ans); renderPlayer();
    try { await fb.sendAnswer(P.pin, P.uid, i, k); }
    catch (e) {
      delete P.ans[i]; store.set("quiz_ans_" + P.pin, P.ans);
      P.view = ""; renderPlayer();
      const box = document.createElement("div"); box.className = "err"; box.style.marginTop = "12px";
      box.textContent = remaining() > 0 ? "Não foi possível enviar. Toque de novo." : "O tempo acabou antes do envio.";
      $app.querySelector(".pbtns,.pgrid,.center")?.after(box);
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
  const locked = P.lock[g.qIndex] && me.last.choice === null;
  const cls = me.last.choice === null ? "none" : (me.last.correct ? "ok" : "no");
  const title = cls === "ok" ? "Acertou!" : (cls === "no" ? "Errou" : (locked ? "Bloqueada" : "Sem resposta"));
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
  store.del("quiz_player"); store.del("quiz_ans_" + P.pin); store.del("quiz_lock_" + P.pin);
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
  fb = await import("./fb.js?v=20261211b");
  window.addEventListener("hashchange", () => location.reload());
  return (location.hash === "#professor" ? host : player)();
})().catch((e) => {
  $app.innerHTML = `<div class="center"><div class="panel"><h2>Não foi possível abrir o quiz</h2><p>${esc(msgErro(e))}</p></div></div>`;
});
