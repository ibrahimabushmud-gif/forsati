import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

const CORE_CATEGORIES = [
  "جواز السفر أو الهوية",
  "شهادة الميلاد",
  "الشهادات وكشوف العلامات",
  "الشهادة الكرتونية",
  "خطاب الدافع والسيرة الذاتية",
  "شهادة عدم محكومية"
];

let studentsCache = [];

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 3200);
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function formatStudentCode(seq = 1, countryCode = "p") {
  const safeSeq = Math.max(1, Number(seq) || 1);
  const yearTwo = String(new Date().getFullYear()).slice(-2);
  const suffix = String(countryCode || "p").trim().toLowerCase().slice(0, 2) || "p";
  return `${String(safeSeq).padStart(6, "0")}${yearTwo}${suffix}`;
}

function formatFileSize(bytes = 0) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function switchAdminTab(tab) {
  document.querySelectorAll("[data-admin-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.adminTab === tab);
  });
  $("#panel-students")?.classList.toggle("hidden", tab !== "students");
  $("#panel-membership")?.classList.toggle("hidden", tab !== "membership");
}

/* ---------- تحميل الطلاب ---------- */
async function loadStudents() {
  const box = $("#studentsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "users"));
    studentsCache = snap.docs
      .map(d => ({ id: d.id, uid: d.id, ...d.data() }))
      .filter(u => u.uid !== ADMIN_UID)
      .sort((a, b) => (a.studentSeq || 999999) - (b.studentSeq || 999999));

    if (!studentsCache.length) {
      box.innerHTML = `<p class="muted">لا يوجد طلاب مسجلون بعد.</p>`;
      return;
    }

    box.innerHTML = studentsCache.map(st => {
      const code = formatStudentCode(st.studentSeq || 1, st.countryCode || "p");
      return `
        <div class="dash-item" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>${esc(st.name || "طالب بدون اسم")} <span class="status-pill">${esc(code)}</span></strong>
            <small>${esc(st.email || "")} ${st.whatsapp ? `| واتساب: ${esc(st.whatsapp)}` : ""}</small>
            <small>${esc(st.country || "غير محدد")} • ${esc(st.education || "غير محدد")} • ${esc(st.major || "غير محدد")}</small>
          </div>
          <button class="btn btn-primary inspect-student-btn" type="button" data-uid="${esc(st.uid)}">عرض الملف والمستندات</button>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل الطلاب. تحقق من صلاحيات Firestore.</p>`;
  }
}

/* ---------- عرض تفاصيل ومستندات طالب محدد ---------- */
function ensureInspectorContainer() {
  let panel = $("#adminStudentInspector");
  if (panel) return panel;
  panel = document.createElement("section");
  panel.id = "adminStudentInspector";
  panel.className = "dash-card hidden";
  $("#panel-students")?.after(panel);
  return panel;
}

async function inspectStudent(uid) {
  const st = studentsCache.find(u => u.uid === uid);
  if (!st) return;

  const panel = ensureInspectorContainer();
  panel.classList.remove("hidden");
  panel.innerHTML = `<p class="muted">جارٍ تحميل بيانات ومستندات الطالب...</p>`;

  const code = formatStudentCode(st.studentSeq || 1, st.countryCode || "p");

  let docs = [];
  try {
    const docSnap = await getDocs(collection(db, "users", uid, "documents"));
    docs = docSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error(err);
  }

  const coreDocs = docs.filter(d => CORE_CATEGORIES.includes(d.category));
  const otherDocs = docs.filter(d => !CORE_CATEGORIES.includes(d.category));

  const renderDocList = list => list.length
    ? list.map(d => `
        <div class="dash-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong>📄 ${esc(d.title || d.category)}</strong>
            <small>${esc(d.category)} ${d.fileName ? `• ${esc(d.fileName)} (${esc(formatFileSize(d.fileSize))})` : ""}</small>
            ${d.note ? `<small>ملاحظة: ${esc(d.note)}</small>` : ""}
          </div>
          <div>
            ${d.externalUrl ? `<a class="btn btn-outline" href="${esc(d.externalUrl)}" target="_blank" rel="noopener noreferrer">فتح الملف ↗</a>` : `<span class="status-pill">مرفوع محلياً على جهاز الطالب</span>`}
          </div>
        </div>
      `).join("")
    : `<p class="muted">لا توجد مستندات في هذا القسم.</p>`;

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <div>
        <h3>ملف الطالب: ${esc(st.name || "طالب")}</h3>
        <small class="muted">المعرّف: <strong>${esc(code)}</strong> • ${esc(st.email || "")}</small>
      </div>
      <button class="btn btn-outline" type="button" id="closeInspectorBtn">إغلاق</button>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
      <div class="dash-item"><strong>واتساب</strong><small>${esc(st.whatsapp || "—")}</small></div>
      <div class="dash-item"><strong>الدولة</strong><small>${esc(st.country || "—")}</small></div>
      <div class="dash-item"><strong>المرحلة</strong><small>${esc(st.education || "—")}</small></div>
      <div class="dash-item"><strong>التخصص</strong><small>${esc(st.major || "—")}</small></div>
    </div>

    <div style="display:grid;gap:8px;">
      <label style="font-weight:800;">ملاحظات وتوجيهات الإدارة للطالب</label>
      <textarea id="adminStudentNotesInput" rows="3" placeholder="اكتب ملاحظة أو توجيه للطالب...">${esc(st.adminNotes || "")}</textarea>
      <div><button class="btn btn-gold" type="button" id="saveAdminNotesBtn">حفظ ملاحظة الإدارة</button></div>
    </div>

    <div style="display:grid;gap:12px;">
      <div>
        <h4>المستندات الأساسية (${coreDocs.length} / ${CORE_CATEGORIES.length})</h4>
        <div class="dash-list">${renderDocList(coreDocs)}</div>
      </div>
      <div>
        <h4>ملفات أخرى (${otherDocs.length})</h4>
        <div class="dash-list">${renderDocList(otherDocs)}</div>
      </div>
    </div>
  `;

  $("#closeInspectorBtn")?.addEventListener("click", () => panel.classList.add("hidden"));
  $("#saveAdminNotesBtn")?.addEventListener("click", async () => {
    const notes = ($("#adminStudentNotesInput")?.value || "").trim();
    try {
      await setDoc(doc(db, "users", uid), { adminNotes: notes }, { merge: true });
      st.adminNotes = notes;
      toast("تم حفظ ملاحظة الإدارة.");
    } catch (err) {
      console.error(err);
      toast("تعذر حفظ الملاحظة.");
    }
  });
}

/* ---------- طلبات كروت العضوية ---------- */
async function loadMembershipRequests() {
  const box = $("#membershipRequestsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "membership_requests"));
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لا توجد طلبات كروت عضوية حالياً.</p>`;
      return;
    }

    box.innerHTML = items.map(req => {
      const st = req.status || "قيد المراجعة";
      return `
        <div class="dash-item" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>${esc(req.studentName || "طالب")} <span class="status-pill ${st === "مكتمل" ? "done" : ""}">${esc(st)}</span></strong>
            <small>المعرّف: ${esc(req.studentCode || "—")} • ${esc(req.email || "")}</small>
            ${req.note ? `<small>ملاحظة الطالب: ${esc(req.note)}</small>` : ""}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-outline card-status-btn" type="button" data-id="${esc(req.id)}" data-status="قيد المراجعة">قيد المراجعة</button>
            <button class="btn btn-outline card-status-btn" type="button" data-id="${esc(req.id)}" data-status="قيد التنفيذ">قيد التنفيذ</button>
            <button class="btn btn-gold card-status-btn" type="button" data-id="${esc(req.id)}" data-status="مكتمل">مكتمل ✓</button>
            <button class="btn btn-outline del-card-req-btn" type="button" data-id="${esc(req.id)}" style="color:#c0392b;">حذف</button>
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل طلبات كروت العضوية.</p>`;
  }
}

document.querySelectorAll("[data-admin-tab]").forEach(btn => {
  btn.addEventListener("click", () => switchAdminTab(btn.dataset.adminTab));
});

document.addEventListener("click", async e => {
  const inspectBtn = e.target.closest(".inspect-student-btn");
  if (inspectBtn) return inspectStudent(inspectBtn.dataset.uid);

  const statusBtn = e.target.closest(".card-status-btn");
  if (statusBtn) {
    try {
      await updateDoc(doc(db, "membership_requests", statusBtn.dataset.id), {
        status: statusBtn.dataset.status,
        updatedAt: serverTimestamp()
      });
      toast(`تم تحديث الحالة إلى: ${statusBtn.dataset.status}`);
      return loadMembershipRequests();
    } catch (err) {
      console.error(err);
      toast("تعذر تحديث الحالة.");
    }
  }

  const delBtn = e.target.closest(".del-card-req-btn");
  if (delBtn) {
    try {
      await deleteDoc(doc(db, "membership_requests", delBtn.dataset.id));
      toast("تم حذف الطلب.");
      return loadMembershipRequests();
    } catch (err) {
      console.error(err);
      toast("تعذر حذف الطلب.");
    }
  }
});

$("#logoutBtn")?.addEventListener("click", async () => {
  try { await signOut(auth); } finally { window.location.replace("index.html"); }
});

if (!firebaseReady) {
  window.location.replace("index.html");
} else {
  onAuthStateChanged(auth, async user => {
    if (!user) return window.location.replace("index.html");
    if (user.uid !== ADMIN_UID) return window.location.replace("dashboard.html");
    if ($("#adminMeta")) $("#adminMeta").textContent = `مسجّل الدخول كمدير (${user.email || ""})`;
    await Promise.all([loadStudents(), loadMembershipRequests()]);
  });
}
