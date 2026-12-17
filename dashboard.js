import { db, auth, firebaseReady } from "./firebase.js";

import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";
const MAX_PDF_SIZE_MB = 15;

let currentUser = null;
let currentStudentWhatsapp = "";
let isLoggingOut = false;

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
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function normalizePhone(phone = "") {
  return String(phone).replace(/\D/g, "");
}

function showMessage(selector, message, success = false) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.style.color = success ? "#16834a" : "#c0392b";
}

function switchDashTab(tab) {
  document.querySelectorAll("[data-dash-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.dashTab === tab);
  });
  $("#panel-profile")?.classList.toggle("hidden", tab !== "profile");
  $("#panel-documents")?.classList.toggle("hidden", tab !== "documents");
  $("#panel-consultations")?.classList.toggle("hidden", tab !== "consultations");
  $("#panel-notes")?.classList.toggle("hidden", tab !== "notes");
}

function formatFileSize(bytes = 0) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function loadStudentProfile(user) {
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    const data = snap.exists() ? snap.data() : {};
    currentStudentWhatsapp = data.whatsapp || "";

    const displayName = data.name || user.displayName || user.email?.split("@")[0] || "طالب فرصتي";
    if ($("#studentGreeting")) $("#studentGreeting").textContent = `مرحباً بك، ${displayName}`;
    if ($("#studentMeta")) $("#studentMeta").textContent = user.email || "";

    if ($("#profileName")) $("#profileName").value = data.name || user.displayName || "";
    if ($("#profileEmail")) $("#profileEmail").value = user.email || "";
    if ($("#profileWhatsapp")) $("#profileWhatsapp").value = data.whatsapp || "";
    if ($("#profileCountry")) $("#profileCountry").value = data.country || "";
    if ($("#profileEducation")) $("#profileEducation").value = data.education || "";
    if ($("#profileMajor")) $("#profileMajor").value = data.major || "";

    const notesBox = $("#adminNotesBox");
    if (notesBox) {
      if (data.adminNotes && String(data.adminNotes).trim()) {
        notesBox.innerHTML = `
          <div class="dash-item">
            <div>
              <strong>ملاحظة من إدارة المنصة</strong>
              <small style="color:#172b42;margin-top:6px;">${esc(data.adminNotes)}</small>
            </div>
          </div>
        `;
      } else {
        notesBox.innerHTML = `<p class="muted">لا توجد ملاحظات إضافية مسجلة على حسابك حالياً.</p>`;
      }
    }
  } catch (err) {
    console.error(err);
  }
}

async function saveStudentProfile(event) {
  event.preventDefault();
  if (!currentUser) return;

  try {
    const whatsappVal = $("#profileWhatsapp").value.trim();
    await setDoc(doc(db, "users", currentUser.uid), {
      uid: currentUser.uid,
      name: $("#profileName").value.trim(),
      email: currentUser.email || "",
      whatsapp: whatsappVal,
      country: $("#profileCountry").value.trim(),
      education: $("#profileEducation").value,
      major: $("#profileMajor").value.trim()
    }, { merge: true });

    currentStudentWhatsapp = whatsappVal;
    if ($("#studentGreeting")) {
      $("#studentGreeting").textContent = `مرحباً بك، ${$("#profileName").value.trim() || "طالب فرصتي"}`;
    }
    showMessage("#profileMessage", "تم حفظ بياناتك بنجاح.", true);
    toast("تم حفظ بياناتك بنجاح.");
    await loadStudentConsultations(currentUser);
  } catch (err) {
    console.error(err);
    showMessage("#profileMessage", "تعذر حفظ البيانات.");
  }
}

async function loadStudentDocuments(user) {
  const box = $("#studentDocsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "users", user.uid, "documents"));
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!items.length) {
      box.innerHTML = `<p class="muted">لم تقم بإضافة أي ملفات PDF بعد. أضف شهاداتك ووثائقك ليتم تسجيلها في حسابك.</p>`;
      return;
    }

    box.innerHTML = items.map(item => {
      const sizeText = item.fileSize ? ` (${formatFileSize(item.fileSize)})` : "";
      const fileLink = item.externalUrl || "";
      return `
        <div class="dash-item">
          <div style="flex:1;min-width:220px;">
            <strong>📄 ${esc(item.title || "مستند PDF")}</strong>
            <small>النوع: ${esc(item.category || "مستند أكاديمي")} ${item.fileName ? `| الملف: ${esc(item.fileName)}${esc(sizeText)}` : ""}</small>
            ${item.note ? `<small style="color:#172b42;margin-top:4px;">ملاحظة: ${esc(item.note)}</small>` : ""}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="status-pill done">مسجّل في حسابك</span>
            ${fileLink ? `<a class="btn btn-outline" href="${esc(fileLink)}" target="_blank" rel="noopener noreferrer">فتح الرابط ↗</a>` : ""}
            <button class="btn btn-outline del-doc-btn" type="button" data-id="${esc(item.id)}" style="color:#c0392b;border-color:#f5c2c0;">
              حذف
            </button>
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل المستندات المحفوظة.</p>`;
  }
}

async function addStudentDocument(event) {
  event.preventDefault();
  if (!currentUser) return;

  const category = ($("#docCategory")?.value || "").trim();
  const title = ($("#docTitle")?.value || "").trim();
  const fileInput = $("#docPdfFile");
  const file = fileInput?.files?.[0] || null;
  const externalUrl = ($("#docExternalUrl")?.value || "").trim();
  const note = ($("#docNote")?.value || "").trim();
  const submitBtn = $("#saveDocBtn");

  if (!category || !title) {
    showMessage("#docMessage", "يرجى اختيار نوع المستند وكتابة عنوان واضح.");
    return;
  }

  if (!file && !externalUrl) {
    showMessage("#docMessage", "يرجى اختيار ملف PDF من جهازك أو إرفاق رابط للملف.");
    return;
  }

  if (file) {
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      showMessage("#docMessage", "يُسمح فقط باختيار الملفات بصيغة PDF.");
      return;
    }
    if (file.size > MAX_PDF_SIZE_MB * 1024 * 1024) {
      showMessage("#docMessage", `حجم ملف PDF يجب ألا يتجاوز ${MAX_PDF_SIZE_MB} ميجابايت.`);
      return;
    }
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "جارٍ الحفظ...";
  }

  try {
    await addDoc(collection(db, "users", currentUser.uid, "documents"), {
      uid: currentUser.uid,
      category,
      title,
      fileName: file ? file.name : "",
      fileSize: file ? file.size : 0,
      externalUrl,
      note,
      createdAt: serverTimestamp()
    });

    $("#studentDocForm")?.reset();
    showMessage("#docMessage", "تم حفظ بيانات المستند في حسابك بنجاح.", true);
    toast("تم حفظ المستند في ملفي.");
    await loadStudentDocuments(currentUser);
  } catch (err) {
    console.error(err);
    showMessage("#docMessage", "تعذر حفظ المستند. تحقق من اتصال الإنترنت أو قواعد Firestore.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "حفظ المستند في ملفي";
    }
  }
}

async function deleteStudentDocument(docId) {
  if (!currentUser || !docId) return;

  try {
    await deleteDoc(doc(db, "users", currentUser.uid, "documents", docId));
    toast("تم حذف المستند.");
    await loadStudentDocuments(currentUser);
  } catch (err) {
    console.error(err);
    toast("تعذر حذف المستند.");
  }
}

async function loadStudentConsultations(user) {
  const box = $("#consultationsList");
  if (!box) return;

  try {
    const snap = await getDocs(collection(db, "consultations"));
    const userEmail = String(user.email || "").trim().toLowerCase();
    const userPhoneDigits = normalizePhone(currentStudentWhatsapp || $("#profileWhatsapp")?.value || "");

    const mine = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(c => {
        const sameUid = Boolean(c.uid && c.uid === user.uid);
        const sameEmail = Boolean(userEmail && c.studentEmail && String(c.studentEmail).trim().toLowerCase() === userEmail);
        const cPhoneDigits = normalizePhone(c.studentWhatsapp || c.studentPhone || "");
        const samePhone = Boolean(userPhoneDigits && cPhoneDigits && (cPhoneDigits.endsWith(userPhoneDigits) || userPhoneDigits.endsWith(cPhoneDigits)));
        return sameUid || sameEmail || samePhone;
      })
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!mine.length) {
      box.innerHTML = `<p class="muted">لم تقم بإرسال طلبات استشارة بعد. يمكنك إرسال طلب من الصفحة الرئيسية.</p>`;
      return;
    }

    box.innerHTML = mine.map(c => {
      const done = c.status === "مكتمل" || c.status === "تم التواصل";
      return `
        <div class="dash-item">
          <div style="flex:1;min-width:220px;">
            <strong>${esc(c.type || "استشارة")} — ${esc(c.major || "")}</strong>
            <small>المرحلة: ${esc(c.education || "غير محدد")} ${c.preferredTime ? `| الموعد المفضل: ${esc(c.preferredTime)}` : ""}</small>
            <small style="color:#172b42;margin-top:4px;">${esc(c.details || "")}</small>
            ${c.adminReply ? `<small style="color:#1767b2;font-weight:700;margin-top:6px;">رد الإدارة: ${esc(c.adminReply)}</small>` : ""}
          </div>
          <span class="status-pill ${done ? "done" : ""}">${esc(c.status || "قيد المراجعة")}</span>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="muted">تعذر تحميل طلبات الاستشارة. تأكد من نشر قواعد Firestore.</p>`;
  }
}

document.querySelectorAll("[data-dash-tab]").forEach(btn => {
  btn.addEventListener("click", () => switchDashTab(btn.dataset.dashTab));
});

$("#profileForm")?.addEventListener("submit", saveStudentProfile);
$("#studentDocForm")?.addEventListener("submit", addStudentDocument);

$("#studentDocsList")?.addEventListener("click", async event => {
  const btn = event.target.closest(".del-doc-btn");
  if (!btn) return;
  await deleteStudentDocument(btn.dataset.id);
});

$("#logoutBtn")?.addEventListener("click", async () => {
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

    if (user.uid === ADMIN_UID) {
      window.location.replace("admin.html");
      return;
    }

    currentUser = user;
    loadedOnce = true;
    await loadStudentProfile(user);
    await Promise.all([
      loadStudentDocuments(user),
      loadStudentConsultations(user)
    ]);
  });
}
