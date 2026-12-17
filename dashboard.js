import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  where,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let currentUser = null;
let isLoggingOut = false;

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function showMessage(selector, message, success = false) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.style.color = success ? "#16834a" : "#c0392b";
}

function switchTab(tab) {
  document.querySelectorAll("[data-dash-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.dashTab === tab);
  });
  $("#panel-profile")?.classList.toggle("hidden", tab !== "profile");
  $("#panel-consultations")?.classList.toggle("hidden", tab !== "consultations");
  $("#panel-notes")?.classList.toggle("hidden", tab !== "notes");
}

async function loadProfile(user) {
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    const data = snap.exists() ? snap.data() : {};

    const displayName = data.name || user.displayName || "طالب فرصتي";
    if ($("#studentGreeting")) $("#studentGreeting").textContent = `مرحباً ${displayName}`;
    if ($("#studentMeta")) $("#studentMeta").textContent = user.email || "";

    if ($("#profileName")) $("#profileName").value = data.name || user.displayName || "";
    if ($("#profileEmail")) $("#profileEmail").value = user.email || "";
    if ($("#profileWhatsapp")) $("#profileWhatsapp").value = data.whatsapp || "";
    if ($("#profileCountry")) $("#profileCountry").value = data.country || "";
    if ($("#profileEducation")) $("#profileEducation").value = data.education || "";
    if ($("#profileMajor")) $("#profileMajor").value = data.major || "";

    if ($("#adminNotesBox")) {
      const notes = data.adminNotes || data.notes || "";
      $("#adminNotesBox").innerHTML = notes
        ? `<div class="dash-item"><div><strong>ملاحظة الإدارة</strong><small>${esc(notes)}</small></div></div>`
        : `<p class="muted">لا توجد ملاحظات إضافية مسجلة على حسابك حالياً.</p>`;
    }
  } catch (err) {
    console.error(err);
    toast("تعذر تحميل بيانات الملف الشخصي.");
  }
}

async function saveProfile(event) {
  event.preventDefault();
  if (!currentUser) return;

  const updated = {
    name: $("#profileName").value.trim(),
    email: currentUser.email || "",
    whatsapp: $("#profileWhatsapp").value.trim(),
    country: $("#profileCountry").value.trim(),
    education: $("#profileEducation").value.trim(),
    major: $("#profileMajor").value.trim(),
    updatedAt: serverTimestamp()
  };

  if (!updated.name) {
    showMessage("#profileMessage", "يرجى إدخال الاسم الكامل.");
    return;
  }

  try {
    await setDoc(doc(db, "users", currentUser.uid), updated, { merge: true });
    if ($("#studentGreeting")) $("#studentGreeting").textContent = `مرحباً ${updated.name}`;
    showMessage("#profileMessage", "تم حفظ بياناتك بنجاح.", true);
    toast("تم حفظ بياناتك بنجاح.");
  } catch (err) {
    console.error(err);
    showMessage("#profileMessage", "تعذر حفظ البيانات.");
  }
}

async function loadConsultations(uid) {
  const box = $("#consultationsList");
  if (!box) return;

  try {
    const q = query(collection(db, "consultations"), where("uid", "==", uid));
    const snap = await getDocs(q);
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لم ترسل أي طلب استشارة بعد.</p>`;
      return;
    }

    box.innerHTML = items.map(c => {
      const status = c.status || "قيد المراجعة";
      const isDone = status.includes("مكتمل") || status.includes("تم");
      return `
        <div class="dash-item">
          <div>
            <strong>${esc(c.type || "استشارة أكاديمية")} — ${esc(c.major || "")}</strong>
            <small>${esc(c.details || "")}</small>
            ${c.adminReply ? `<small style="display:block;color:#1767b2;font-weight:700;margin-top:4px;">رد الإدارة: ${esc(c.adminReply)}</small>` : ""}
          </div>
          <span class="status-pill ${isDone ? "done" : ""}">${esc(status)}</span>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل الاستشارات.</p>`;
  }
}

document.querySelectorAll("[data-dash-tab]").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.dashTab));
});

$("#profileForm")?.addEventListener("submit", saveProfile);

$("#logoutBtn")?.addEventListener("click", async () => {
  if (isLoggingOut) return;
  isLoggingOut = true;
  const btn = $("#logoutBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "جارٍ الخروج...";
  }
  try {
    await signOut(auth);
  } catch (err) {
    console.error("Logout error:", err);
  } finally {
    window.location.replace("index.html");
  }
});

if (!firebaseReady) {
  window.location.replace("index.html");
} else {
  let initialized = false;
  onAuthStateChanged(auth, async user => {
    if (isLoggingOut) return;
    if (!user) {
      if (initialized) window.location.replace("index.html");
      return;
    }
    if (user.uid === ADMIN_UID) {
      window.location.replace("admin.html");
      return;
    }
    initialized = true;
    currentUser = user;
    await Promise.all([loadProfile(user), loadConsultations(user.uid)]);
  });
}
