// Camada de acesso ao Firebase (Auth + Firestore).
// O resto do site só conversa com as funções exportadas aqui.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, signInWithRedirect, GoogleAuthProvider, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where,
  onSnapshot, serverTimestamp, writeBatch, increment,
  getCountFromServer
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./config.js?v=20261211b";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const SNAP = { serverTimestamps: "estimate" };

const ms = (v) => (v && typeof v.toMillis === "function") ? v.toMillis() : (typeof v === "number" ? v : null);
function plain(data) {
  if (!data) return data;
  const o = {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v.toMillis === "function") o[k] = v.toMillis();
    else if (v && typeof v === "object" && !Array.isArray(v)) o[k] = plain(v);
    else o[k] = v;
  }
  return o;
}

export const SERVER_TIME = "__server_time__";
function prep(obj) {
  const o = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === SERVER_TIME) o[k] = serverTimestamp();
    else if (v && typeof v === "object" && v.__inc !== undefined) o[k] = increment(v.__inc);
    else o[k] = v;
  }
  return o;
}
export const inc = (n) => ({ __inc: n });

// ---------- autenticação ----------
export function waitUser() {
  return new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); });
}
export async function ensureAnon() {
  const u = await waitUser();
  if (u) return u;
  return (await signInAnonymously(auth)).user;
}
export async function signInProfessor() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    const r = await signInWithPopup(auth, provider);
    return r.user;
  } catch (e) {
    // Navegador que bloqueia janelas: faz o login na mesma aba
    if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) {
      await signInWithRedirect(auth, provider);
    }
    throw e;
  }
}
export async function logout() { await signOut(auth); }

// Diferença entre o relógio do servidor e o do aparelho (ms)
export async function serverOffset(uid) {
  const ref = doc(db, "clock", uid);
  const t0 = Date.now();
  await setDoc(ref, { t: serverTimestamp() });
  const s = await getDoc(ref);
  const t1 = Date.now();
  return ms(s.data().t) - (t0 + t1) / 2;
}

// ---------- banco de perguntas (só o professor lê e grava) ----------
export async function loadQuestions() {
  const snap = await getDocs(collection(db, "questions"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.ordem - b.ordem);
}
export async function importQuestions(list) {
  // grava (ou substitui) salas e perguntas, em lotes de até 400
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(db);
    for (const q of list.slice(i, i + 400)) {
      const { id, ...rest } = q;
      batch.set(doc(db, "questions", id), rest);
    }
    await batch.commit();
  }
}
export async function updateQuestionDoc(id, patch) { await updateDoc(doc(db, "questions", id), patch); }
export async function deleteQuestionDocs(ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + 400)) batch.delete(doc(db, "questions", id));
    await batch.commit();
  }
}

// ---------- partidas ----------
export async function getGame(pin) {
  const s = await getDoc(doc(db, "games", pin));
  return s.exists() ? plain(s.data({ serverTimestamps: "estimate" })) : null;
}
export async function createGame(pin, data) { await setDoc(doc(db, "games", pin), prep(data)); }
export async function updateGame(pin, patch) { await updateDoc(doc(db, "games", pin), prep(patch)); }
export function watchGame(pin, cb) {
  return onSnapshot(doc(db, "games", pin), (s) => cb(s.exists() ? plain(s.data(SNAP)) : null), () => cb(null));
}

// ---------- jogadores ----------
export async function joinGame(pin, uid, name) {
  await setDoc(doc(db, "games", pin, "players", uid), { name, score: 0, joinedAt: serverTimestamp() });
}
export async function getPlayer(pin, uid) {
  const s = await getDoc(doc(db, "games", pin, "players", uid));
  return s.exists() ? plain(s.data(SNAP)) : null;
}
export function watchPlayers(pin, cb) {
  return onSnapshot(collection(db, "games", pin, "players"), (snap) =>
    cb(snap.docs.map((d) => ({ uid: d.id, ...plain(d.data(SNAP)) }))));
}
export async function listPlayers(pin) {
  const snap = await getDocs(collection(db, "games", pin, "players"));
  return snap.docs.map((d) => ({ uid: d.id, ...plain(d.data()) }));
}
export async function countPlayers(pin) {
  const snap = await getCountFromServer(collection(db, "games", pin, "players"));
  return snap.data().count;
}
export function watchPlayer(pin, uid, cb) {
  return onSnapshot(doc(db, "games", pin, "players", uid), (s) => cb(s.exists() ? plain(s.data(SNAP)) : null));
}
export async function removePlayer(pin, uid) { await deleteDoc(doc(db, "games", pin, "players", uid)); }
export async function updatePlayers(pin, updates) {
  // updates: [{ uid, data }] — em lotes de até 400
  for (let i = 0; i < updates.length; i += 400) {
    const batch = writeBatch(db);
    for (const u of updates.slice(i, i + 400)) batch.update(doc(db, "games", pin, "players", u.uid), prep(u.data));
    await batch.commit();
  }
}

// ---------- respostas ----------
export async function sendAnswer(pin, uid, q, choice) {
  await setDoc(doc(db, "games", pin, "answers", q + "_" + uid), { uid, q, choice, at: serverTimestamp() });
}
export function watchAnswers(pin, q, cb) {
  return onSnapshot(query(collection(db, "games", pin, "answers"), where("q", "==", q)), (snap) =>
    cb(snap.docs.map((d) => plain(d.data(SNAP)))));
}
export async function getAnswers(pin, q) {
  const snap = await getDocs(query(collection(db, "games", pin, "answers"), where("q", "==", q)));
  return snap.docs.map((d) => plain(d.data()));
}
