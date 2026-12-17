import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let studentsCache = [];
let editingStudentId = null;
let isLoggingOut = false;

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 3000);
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

function switchAdminTab(tab) {
  document.querySelectorAll("[data-admin-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.adminTab === tab);
  });
  $("#tab-scholarships")?.classList.toggle("hidden", tab !== "scholarships");
  $("#tab-banners")?.classList.toggle("hidden", tab !== "banners");
  $("#tab-students")?.classList.toggle("hidden", tab !== "students");
  $("#tab-consultations")?.classList.toggle("hidden", tab !== "consultations");
}

async function loadScholarshipsAdmin() {
  const box = $("#adminScholarshipsList");
  if (!box) return;

  try {
    const snap = await getDocs(query(collection(db, "scholarships"), orderBy("createdAt", "desc")));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لا توجد منح منشورة بعد.</p>`;
      return;
    }

    box.innerHTML = items.map(s => `
      <div class="admin-item">
        <div>
          <strong>${esc(s.title)}</strong>
          <small>${esc(s.country || "")} — ${esc(s.degree || "")} — ${esc(s.funding || "")}</small>
        </div>
        <button class="btn btn-danger del-sch-btn" type="button" data-id="${esc(s.id)}">حذف</button>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل المنح.</p>`;
  }
}

async function addScholarship(event) {
  event.preventDefault();
  try {
    await addDoc(collection(db, "scholarships"), {
      title: $("#schTitle").value.trim(),
      country: $("#schCountry").value.trim(),
      university: $("#schUniversity").value.trim(),
      degree: $("#schDegree").value,
      funding: $("#schFunding").value,
      deadline: $("#schDeadline").value.trim(),
      applyUrl: $("#schApplyUrl").value.trim(),
      image: $("#schImage").value.trim(),
      requirements: $("#schRequirements").value.trim(),
      description: $("#schDescription").value.trim(),
      createdAt: serverTimestamp()
    });
    $("#addScholarshipForm").reset();
    showMessage("#schMessage", "تم نشر المنحة بنجاح.", true);
    toast("تم نشر المنحة بنجاح.");
    loadScholarshipsAdmin();
  } catch (err) {
    console.error(err);
    showMessage("#schMessage", "تعذر نشر المنحة.");
  }
}

async function loadBannersAdmin() {
  const box = $("#adminBannersList");
  if (!box) return;

  try {
    const snap = await getDocs(query(collection(db, "banners"), orderBy("order", "asc")));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لا توجد بنرات حالياً.</p>`;
      return;
    }

    box.innerHTML = items.map(b => `
      <div class="admin-item">
        <div>
          <strong>${esc(b.title || "بنر")}</strong>
          <small>الترتيب: ${esc(b.order ?? 1)}</small>
        </div>
        <button class="btn btn-danger del-banner-btn" type="button" data-id="${esc(b.id)}">حذف</button>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل البنرات.</p>`;
  }
}

async function addBanner(event) {
  event.preventDefault();
  try {
    await addDoc(collection(db, "banners"), {
      title: $("#bannerTitle").value.trim(),
      order: Number($("#bannerOrder").value) || 1,
      image: $("#bannerImage").value.trim(),
      link: $("#bannerLink").value.trim(),
      active: true,
      createdAt: serverTimestamp()
    });
    $("#addBannerForm").reset();
    showMessage("#bannerMessage", "تمت إضافة البنر بنجاح.", true);
    toast("تمت إضافة البنر بنجاح.");
    loadBannersAdmin();
  } catch (err) {
    console.error(err);
    showMessage("#bannerMessage", "تعذر إضافة البنر.");
  }
}

async function loadStudentsAdmin() {
  const box = $("#adminStudentsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "users"));
    studentsCache = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(u => u.id !== ADMIN_UID);

    if (!studentsCache.length) {
      box.innerHTML = `<p class="muted">لا يوجد طلاب مسجلون في قاعدة البيانات بعد. عند إنشاء حساب طالب جديد سيظهر هنا تلقائياً.</p>`;
      return;
    }

    box.innerHTML = studentsCache.map(u => `
      <div class="admin-item">
        <div>
          <strong>${esc(u.name || "طالب بدون اسم")}</strong>
          <small>${esc(u.email || "بدون بريد")} | واتساب: ${esc(u.whatsapp || "غير محدد")}</small>
          <small>${esc(u.country || "")} ${u.education ? "— " + esc(u.education) : ""} ${u.major ? "— " + esc(u.major) : ""}</small>
          ${u.adminNotes ? `<small style="color:#1767b2;font-weight:700;">ملاحظة الإدارة: ${esc(u.adminNotes)}</small>` : ""}
        </div>
        <button class="btn btn-outline edit-student-btn" type="button" data-id="${esc(u.id)}">تعديل / إضافة تفاصيل</button>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل حسابات الطلاب. تأكد من نشر قواعد Firestore.</p>`;
  }
}

function openStudentEditor(uid) {
  const student = studentsCache.find(s => s.id === uid);
  if (!student) return;

  editingStudentId = uid;
  $("#studentEditorBox")?.classList.remove("hidden");
  if ($("#editingStudentName")) $("#editingStudentName").textContent = student.name || student.email || uid;
  if ($("#editStudentName")) $("#editStudentName").value = student.name || "";
  if ($("#editStudentWhatsapp")) $("#editStudentWhatsapp").value = student.whatsapp || "";
  if ($("#editStudentCountry")) $("#editStudentCountry").value = student.country || "";
  if ($("#editStudentEducation")) $("#editStudentEducation").value = student.education || "";
  if ($("#editStudentMajor")) $("#editStudentMajor").value = student.major || "";
  if ($("#editStudentNotes")) $("#editStudentNotes").value = student.adminNotes || "";
  showMessage("#studentEditMessage", "");
}

async function saveStudentEdits() {
  if (!editingStudentId) return;

  try {
    await updateDoc(doc(db, "users", editingStudentId), {
      name: $("#editStudentName").value.trim(),
      whatsapp: $("#editStudentWhatsapp").value.trim(),
      country: $("#editStudentCountry").value.trim(),
      education: $("#editStudentEducation").value.trim(),
      major: $("#editStudentMajor").value.trim(),
      adminNotes: $("#editStudentNotes").value.trim()
    });
    showMessage("#studentEditMessage", "تم حفظ تعديلات الطالب بنجاح.", true);
    toast("تم حفظ تعديلات الطالب.");
    await loadStudentsAdmin();
  } catch (err) {
    console.error(err);
    showMessage("#studentEditMessage", "تعذر حفظ التعديلات.");
  }
}

async function loadConsultationsAdmin() {
  const box = $("#adminConsultationsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "consultations"));
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لا توجد طلبات استشارة حالياً.</p>`;
      return;
    }

    box.innerHTML = items.map(c => `
      <div class="admin-item">
        <div style="flex:1;min-width:240px;">
          <strong>${esc(c.studentName || "طالب")} — ${esc(c.type || "")}</strong>
          <small>البريد: ${esc(c.studentEmail || "")} | واتساب: ${esc(c.studentWhatsapp || "")}</small>
          <small>التخصص: ${esc(c.major || "")} | المرحلة: ${esc(c.education || "")}</small>
          <small style="color:#172b42;margin-top:6px;">${esc(c.details || "")}</small>
          <input type="text" class="consult-reply-input" data-id="${esc(c.id)}" value="${esc(c.adminReply || "")}" placeholder="اكتب رد الإدارة هنا..." style="margin-top:8px;">
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <select class="consult-status-select" data-id="${esc(c.id)}">
            <option ${c.status === "قيد المراجعة" ? "selected" : ""}>قيد المراجعة</option>
            <option ${c.status === "تم التواصل" ? "selected" : ""}>تم التواصل</option>
            <option ${c.status === "مكتمل" ? "selected" : ""}>مكتمل</option>
          </select>
          <button class="btn btn-primary save-consult-btn" type="button" data-id="${esc(c.id)}">حفظ الرد والحالة</button>
        </div>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل الاستشارات.</p>`;
  }
}

document.querySelectorAll("[data-admin-tab]").forEach(btn => {
  btn.addEventListener("click", () => switchAdminTab(btn.dataset.adminTab));
});

$("#addScholarshipForm")?.addEventListener("submit", addScholarship);
$("#addBannerForm")?.addEventListener("submit", addBanner);
$("#saveStudentEditsBtn")?.addEventListener("click", saveStudentEdits);
$("#cancelStudentEditsBtn")?.addEventListener("click", () => {
  editingStudentId = null;
  $("#studentEditorBox")?.classList.add("hidden");
});

$("#adminScholarshipsList")?.addEventListener("click", async event => {
  const btn = event.target.closest(".del-sch-btn");
  if (!btn) return;
  await deleteDoc(doc(db, "scholarships", btn.dataset.id));
  toast("تم حذف المنحة.");
  loadScholarshipsAdmin();
});

$("#adminBannersList")?.addEventListener("click", async event => {
  const btn = event.target.closest(".del-banner-btn");
  if (!btn) return;
  await deleteDoc(doc(db, "banners", btn.dataset.id));
  toast("تم حذف البنر.");
  loadBannersAdmin();
});

$("#adminStudentsList")?.addEventListener("click", event => {
  const btn = event.target.closest(".edit-student-btn");
  if (!btn) return;
  openStudentEditor(btn.dataset.id);
});

$("#adminConsultationsList")?.addEventListener("click", async event => {
  const btn = event.target.closest(".save-consult-btn");
  if (!btn) return;
  const id = btn.dataset.id;
  const reply = document.querySelector(`.consult-reply-input[data-id="${id}"]`)?.value.trim() || "";
  const status = document.querySelector(`.consult-status-select[data-id="${id}"]`)?.value || "قيد المراجعة";

  await updateDoc(doc(db, "consultations", id), {
    adminReply: reply,
    status
  });
  toast("تم حفظ الرد وحالة الاستشارة.");
});

$("#adminLogoutBtn")?.addEventListener("click", async () => {
  if (isLoggingOut) return;
  isLoggingOut = true;
  try {
    await signOut(auth);
  } catch (err) {
    console.error(err);
  } finally {
    window.location.replace("index.html");
  }
});

if (!firebaseReady) {
  window.location.replace("index.html");
} else {
  let loadedOnce = false;
  let guestRedirectTimer = null;

  onAuthStateChanged(auth, async user => {
    if (isLoggingOut) return;
    clearTimeout(guestRedirectTimer);

    if (user === undefined) return;
    if (!user) {
      if (loadedOnce) {
        window.location.replace("index.html");
        return;
      }
      guestRedirectTimer = setTimeout(() => {
        if (!auth.currentUser && !isLoggingOut) {
          window.location.replace("index.html");
        }
      }, 900);
      return;
    }

    if (user.uid !== ADMIN_UID) {
      window.location.replace("index.html");
      return;
    }

    loadedOnce = true;
    if ($("#adminStatusText")) {
      $("#adminStatusText").textContent = `مرحباً بالمدير (${user.email || ""}) — الجلسة محفوظة`;
    }
    await Promise.all([
      loadScholarshipsAdmin(),
      loadBannersAdmin(),
      loadStudentsAdmin(),
      loadConsultationsAdmin()
    ]);
  });
}
