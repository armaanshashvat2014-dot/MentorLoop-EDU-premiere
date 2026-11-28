/* MentorLoop Core — shared by every page (except index.html).
   Gives: window.ML = { track, addXP, toast, esc, today, level, id }
   Also: auth guard, live Level/Badges widget, sign-out button, extra nav links. */
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {getFirestore,doc,getDoc,setDoc,increment,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {getAuth,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const app = initializeApp({
  apiKey: "AIzaSyAltyInwHSCxX3Mi9LjjPUs1767uo70gDQ",
  authDomain: "mentorloop-premiere.firebaseapp.com",
  projectId: "mentorloop-premiere",
  storageBucket: "mentorloop-premiere.firebasestorage.app",
  messagingSenderId: "55345483492",
  appId: "1:55345483492:web:47407fdbd92a2278aea6f1"
});
const db = getFirestore(app), auth = getAuth(app);
const $ = s => document.querySelector(s);
const pid = () => localStorage.getItem("mentorloop_public_id");
const today = () => new Date().toLocaleDateString("en-CA");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* ---------- LEVELS & BADGES ---------- */
const TITLES = ["Newbie","Learner","Explorer","Scholar","Thinker","Prodigy","Master","Legend"];
const level = p => {
  const l = Math.floor(Math.sqrt(p / 100)) + 1, lo = (l-1)**2 * 100, hi = l**2 * 100;
  return {l, title: TITLES[Math.min(l-1, TITLES.length-1)], pct: Math.round((p-lo)/(hi-lo)*100), need: hi - p};
};
const BADGES = [
  ["🌱","First XP",p=>p>=1], ["🥉","Rookie",p=>p>=100], ["🥈","Scholar",p=>p>=500],
  ["🥇","Master",p=>p>=1000], ["💎","Legend",p=>p>=5000],
  ["🔥","3-Day Streak",(p,s)=>s>=3], ["⚡","7-Day Streak",(p,s)=>s>=7], ["👑","30-Day Streak",(p,s)=>s>=30]
];

/* ---------- STYLE ---------- */
const st = document.createElement("style");
st.textContent = `
#mlToasts{position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;flex-direction:column;gap:10px}
.ml-toast{background:linear-gradient(90deg,#22d3ee,#8b5cf6);color:#fff;font:700 15px Inter,sans-serif;padding:14px 20px;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.4);animation:mlIn .35s}
@keyframes mlIn{from{opacity:0;transform:translateY(20px)}}
.ml-lv{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:18px}
.ml-lv span{color:#94a3b8;font-size:14px;align-self:center}
.ml-bar{height:14px;background:rgba(255,255,255,.08);border-radius:99px;overflow:hidden;margin-top:12px}
.ml-bar i{display:block;height:100%;background:linear-gradient(90deg,#22d3ee,#8b5cf6);transition:width .6s}
#badgesBox{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.ml-b{display:flex;flex-direction:column;align-items:center;width:84px;padding:10px 4px;border-radius:16px;background:rgba(255,255,255,.04);font-size:26px;opacity:.28;filter:grayscale(1)}
.ml-b small{font-size:11px;margin-top:4px;color:#cbd5e1;text-align:center}
.ml-b.on{opacity:1;filter:none;background:rgba(34,211,238,.1);border:1px solid rgba(34,211,238,.3)}
.ml-out{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#cbd5e1;border-radius:12px;padding:8px 14px;font-weight:700;cursor:pointer;font-family:inherit}
.ml-out:hover{color:#fff}
@media(max-width:768px){.nav-links{gap:12px!important}.nav-links a{font-size:12px!important}.ml-out{display:none}}`;
document.head.appendChild(st);

/* ---------- TOAST ---------- */
function toast(msg) {
  let t = $("#mlToasts");
  if (!t) { t = document.createElement("div"); t.id = "mlToasts"; document.body.appendChild(t); }
  const d = document.createElement("div"); d.className = "ml-toast"; d.textContent = msg;
  t.appendChild(d); setTimeout(() => d.remove(), 3200);
}

/* ---------- ACTIVITY (resets automatically every day) ---------- */
async function track(type, n = 1, setOnce = false) {
  const id = pid(); if (!id) return;
  const r = doc(db, "activity", id);
  try {
    const s = await getDoc(r), d = s.exists() ? s.data() : {};
    if (d.day !== today())
      await setDoc(r, {day: today(), [type]: n, lastUpdated: Date.now()});
    else
      await setDoc(r, {[type]: setOnce ? n : increment(n), lastUpdated: Date.now()}, {merge: true});
  } catch (e) { console.warn("track failed", e); }
}

/* ---------- XP ---------- */
async function addXP(n, quiet) {
  const id = pid(); if (!id || !n) return;
  try {
    await setDoc(doc(db, "leaderboard", id), {points: increment(n), updatedAt: Date.now()}, {merge: true});
    if (!quiet) toast(`+${n} XP ⚡`);
  } catch (e) { console.warn("xp failed", e); }
}

/* ---------- LIVE WIDGET ---------- */
function render(d) {
  const p = d.points || 0, s = d.streak || 0, L = level(p);
  const lb = $("#levelBox");
  if (lb) lb.innerHTML = `<div class="ml-lv"><b>Level ${L.l} · ${L.title}</b><span>${p} XP · ${L.need} XP to next level</span></div><div class="ml-bar"><i style="width:${L.pct}%"></i></div>`;
  const bb = $("#badgesBox");
  if (bb) bb.innerHTML = BADGES.map(([i,n,f]) => `<span class="ml-b ${f(p,s)?"on":""}" title="${n}">${i}<small>${n}</small></span>`).join("");
}

/* ---------- AUTH GUARD + SETUP ---------- */
onAuthStateChanged(auth, async u => {
  if (!u) { if (!document.body.hasAttribute("data-public")) location.replace("index.html"); return; }
  try {
    if (!pid()) {
      const m = await getDoc(doc(db, "user_map", u.uid));
      if (m.exists()) localStorage.setItem("mentorloop_public_id", m.data().publicId);
    }
    const id = pid(); if (!id) return;
    setDoc(doc(db, "leaderboard", id), {
      name: localStorage.getItem("mentorloop_name") || u.displayName || "User",
      photo: localStorage.getItem("mentorloop_photo") || u.photoURL || "",
      publicId: id
    }, {merge: true}).catch(() => {});
    onSnapshot(doc(db, "leaderboard", id), s => s.exists() && render(s.data()));
  } catch (e) { console.warn(e); }
});

/* ---------- NAV + SIGN OUT ---------- */
const nl = $(".nav-links");
if (nl) [["points.html","Missions"],["focus.html","Focus"]].forEach(([h,t]) => {
  if (!nl.querySelector(`a[href="${h}"]`)) { const a = document.createElement("a"); a.href = h; a.textContent = t; nl.appendChild(a); }
});

if (nl) {
  const currentPage = location.pathname.split("/").pop() || "home.html";
  nl.querySelectorAll("a[href]").forEach(a => {
    const destination = new URL(a.getAttribute("href"), location.href).pathname.split("/").pop();
    if (destination === currentPage) a.setAttribute("aria-current", "page");
  });
}

const pr = $(".profile");
if (pr) {
  const b = document.createElement("button"); b.className = "ml-out"; b.textContent = "Sign out";
  b.onclick = async () => {
    await signOut(auth);
    ["public_id","photo","name"].forEach(k => localStorage.removeItem("mentorloop_" + k));
    location.href = "index.html";
  };
  pr.appendChild(b);
}

window.ML = {track, addXP, toast, esc, today, level, id: pid, db, auth};
