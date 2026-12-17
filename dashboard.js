import { db, auth, firebaseReady } from "./firebase.js";

import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  addDoc,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.122/firebase-firestore.js".replace("10.122", "10.12.2");

import {
  onAuthStateChanged,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let currentUser = null;
let studentData = {};

const PROFILE_FIELDS = [
  "name", "englishName", "whatsapp", "birthDate", "nationality",
  "country", "city", "passportNo", "passportExpiry",
  "education", "institution", "major", "gpa", "gradYear",
  "targetDegree", "targetMajor", "preferredCountries",
  "englishLevel", "languageTest", "otherLanguages",
  "skills", "experience", "bio"
];

const DOC_LINK_FIELDS = [
  "cvUrl", "transcriptUrl", "passportUrl",
  "motivationUrl", "recommendationUrl", "portfolioUrl"
];

const CHECKLIST_ITEMS = [
  { key: "cv", label: "السيرة الذاتية (CV)", hint: "محدّثة باللغة الإنجليزية أو العربية" },
  { key: "passport", label: "جواز السفر ساري المفعول", hint: "صورة واضحة وممسوحة ضوئياً" },
  { key: "degree", label: "الشهادة الدراسية", hint: "ثانوية عامة أو شهادة جامعية مترجمة" },
  { key: "transcript", label: "كشف العلامات", hint: "مصدّق ومترجم للإنجليزية" },
  { key: "motivation", label: "رسالة الدافع (SOP)", hint: "تشرح أهدافك وسبب اختيار التخصص" },
  { key: "recommendation", label: "رسالتا توصية", hint: "من أساتذة أو مشرفين أكاديميين" },
  { key: "language", label: "إثبات اللغة (IELTS / TOEFL / Duolingo)", hint: "أو شهادة دراسة بالإنجليزية" },
  { key: "photo", label: "صورة شخصية رسمية", hint: "بخلفية بيضاء للاستخدام في النماذج" }
];

const SECTION_TITLES = {
  overview: "نظرة عامة",
  profile: "ملفي الكامل للتقديم",
  documents: "مستنداتي وجاهزية الأوراق",
  saved: "المنح المحفوظة",
  consultations: "استشاراتي وطلباتي"
};

/* =========================
   أدوات مساعدة
========================= */

function toast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
}

function esc(val = "") {
  return String(val).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

async function copyText(text, label = "النص") {
  if (!text) {
    toast("الحقل فارغ حالياً.");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(`تم نسخ ${label} بنجاح.`);
  } catch {
    const temp = document.createElement("textarea");
    temp.value = text;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand("copy");
    temp.remove();
    toast(`تم نسخ ${label} بنجاح.`);
  }
}

/* =========================
   ضغط الصورة الشخصية وحفظها مجاناً
========================= */

function compressImageToBase64(file, maxSize = 240, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("الملف ليس صورة صالحة"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderAvatars(photoData, name = "") {
  const initial = (name || "ط").trim().charAt(0) || "ط";
  const sideEl = $("#sideAvatar");
  const prevEl = $("#photoPreview");

  if (photoData) {
    const imgHtml = `<img src="${photoData}" alt="الصورة الشخصية">`;
    if (sideEl) sideEl.innerHTML = imgHtml;
    if (prevEl) prevEl.innerHTML = imgHtml;
    $("#removePhotoBtn")?.classList.remove("hidden");
  } else {
    if (sideEl) sideEl.textContent = initial;
    if (prevEl) prevEl.textContent = initial;
    $("#removePhotoBtn")?.classList.add("hidden");
  }
}

/* =========================
   التنقل بين الأقسام
========================= */

function switchSection(name) {
  document.querySelectorAll(".dash-section").forEach(sec => {
    sec.classList.toggle("hidden", sec.id !== `sec-${name}`);
  });

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.section === name);
  });

  if ($("#pageTitle")) {
    $("#pageTitle").textContent = SECTION_TITLES[name] || "لوحة الطالب";
  }

  closeMobileSidebar();
}

function closeMobileSidebar() {
  $("#sidebar")?.classList.remove("open");
  $("#sidebarOverlay")?.classList.remove("open");
}

/* =========================
   حساب نسبة اكتمال الملف
========================= */

function calculateCompletion(data) {
  const important = [
    "name", "englishName", "whatsapp", "birthDate", "nationality",
    "country", "education", "institution", "major", "gpa",
    "targetDegree", "targetMajor", "englishLevel", "skills", "bio"
  ];
  const filled = important.filter(k => String(data[k] || "").trim().length > 0).length;
  return Math.round((filled / important.length) * 100);
}

/* =========================
   تعبئة الواجهة ببيانات الطالب
========================= */

function populateUI() {
  const displayName = studentData.name || currentUser?.displayName || "طالب فرصتي";

  $("#sideName").textContent = displayName;
  $("#sideEmail").textContent = currentUser?.email || "";
  $("#sideStatusBadge").textContent = studentData.accountStatus || "حساب طالب نشط";
  $("#bannerWelcome").textContent = `مرحباً ${displayName} 👋`;
  $("#topGreeting").textContent = studentData.targetMajor
    ? `مسارك المستهدف: ${studentData.targetMajor}`
    : "أكمل بياناتك لتسريع التقديم على المنح";

  renderAvatars(studentData.photoData, displayName);

  // تعبئة حقول النموذج
  $("#f_email").value = currentUser?.email || "";
  PROFILE_FIELDS.forEach(key => {
    const input = $("#f_" + key);
    if (input) input.value = studentData[key] || (key === "name" ? displayName : "");
  });

  // تعبئة روابط المستندات
  const links = studentData.docLinks || {};
  DOC_LINK_FIELDS.forEach(key => {
    const input = $("#doc_" + key);
    if (input) input.value = links[key] || "";
  });

  // نسبة الاكتمال
  const pct = calculateCompletion(studentData);
  $("#completionPercentText").textContent = `${pct}%`;
  $("#completionBarFill").style.width = `${pct}%`;
  $("#statCompletion").textContent = `${pct}%`;

  // ملاحظات الإدارة للطالب
  const notes = (studentData.adminNotes || "").trim();
  if (notes) {
    $("#adminNotesBox").classList.remove("hidden");
    $("#adminNotesText").textContent = notes;
  } else {
    $("#adminNotesBox").classList.add("hidden");
  }

  // الحقول الإضافية المضافة من الإدارة
  const customFields = Array.isArray(studentData.customFields) ? studentData.customFields : [];
  if (customFields.length) {
    $("#adminCustomFieldsCard").classList.remove("hidden");
    $("#adminCustomFieldsList").innerHTML = customFields.map((item, idx) => `
      <div class="custom-field-item">
        <div>
          <small>${esc(item.label || "تفصيل إضافي")}</small>
          <strong>${esc(item.value || "—")}</strong>
        </div>
        <button type="button" class="copy-btn" data-copy-raw="${idx}" title="نسخ">
          <i class="fa-regular fa-copy"></i>
        </button>
      </div>
    `).join("");

    $("#adminCustomFieldsList").querySelectorAll("[data-copy-raw]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = customFields[Number(btn.dataset.copyRaw)];
        if (item) copyText(item.value, item.label);
      });
    });
  } else {
    $("#adminCustomFieldsCard").classList.add("hidden");
  }

  renderChecklist();
}

/* =========================
   قائمة التحقق للأوراق
========================= */

function renderChecklist() {
  const container = $("#checklistContainer");
  if (!container) return;

  const readyMap = studentData.docsChecklist || {};
  let readyCount = 0;

  container.innerHTML = CHECKLIST_ITEMS.map(item => {
    const checked = Boolean(readyMap[item.key]);
    if (checked) readyCount++;
    return `
      <label class="check-card ${checked ? "done" : ""}">
        <input type="checkbox" data-check-key="${item.key}" ${checked ? "checked" : ""}>
        <div>
          <strong>${esc(item.label)}</strong>
          <small>${esc(item.hint)}</small>
        </div>
      </label>
    `;
  }).join("");

  $("#statDocsReady").textContent = `${readyCount} / ${CHECKLIST_ITEMS.length}`;

  container.querySelectorAll("input[data-check-key]").forEach(box => {
    box.addEventListener("change", async () => {
      const key = box.dataset.checkKey;
      const updated = { ...(studentData.docsChecklist || {}), [key]: box.checked };
      studentData.docsChecklist = updated;
      renderChecklist();
      try {
        await setDoc(doc(db, "users", currentUser.uid), {
          docsChecklist: updated,
          updatedAt: serverTimestamp()
        }, { merge: true });
        toast("تم تحديث قائمة الأوراق.");
      } catch (err) {
        console.error(err);
        toast("تعذر حفظ التحديث.");
      }
    });
  });
}

/* =========================
   المنح المحفوظة
========================= */

async function loadSavedScholarships() {
  const grid = $("#savedScholarshipsGrid");
  const savedIds = Array.isArray(studentData.savedScholarships) ? studentData.savedScholarships : [];
  $("#statSaved").textContent = savedIds.length;

  if (!savedIds.length) {
    grid.innerHTML = `<p style="color:var(--muted);grid-column:1/-1;">لم تحفظ أي منحة بعد. اضغط على زر "حفظ المنحة" في الصفحة الرئيسية لتظهر هنا.</p>`;
    return;
  }

  try {
    const snap = await getDocs(collection(db, "scholarships"));
    const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const matched = all.filter(s => savedIds.includes(s.id));

    if (!matched.length) {
      grid.innerHTML = `<p style="color:var(--muted);grid-column:1/-1;">لا توجد منح محفوظة متاحة حالياً.</p>`;
      return;
    }

    grid.innerHTML = matched.map(s => `
      <div class="saved-card">
        <h3>${esc(s.title || "منحة دراسية")}</h3>
        <div class="saved-meta">
          <span>🌍 ${esc(s.country || "دولي")}</span>
          <span>🎓 ${esc(Array.isArray(s.degree) ? s.degree.join("، ") : (s.degree || ""))}</span>
          <span>📅 ${esc(s.deadline || "راجع الموقع")}</span>
        </div>
        <div class="saved-actions">
          <a class="btn btn-primary" href="${esc(s.applyUrl || "#")}" target="_blank" rel="noopener">رابط التقديم</a>
          <button type="button" class="btn btn-outline" data-remove-saved="${esc(s.id)}">إزالة</button>
        </div>
      </div>
    `).join("");

    grid.querySelectorAll("[data-remove-saved]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const nextIds = savedIds.filter(id => id !== btn.dataset.removeSaved);
        studentData.savedScholarships = nextIds;
        await setDoc(doc(db, "users", currentUser.uid), {
          savedScholarships: nextIds,
          updatedAt: serverTimestamp()
        }, { merge: true });
        toast("تمت إزالة المنحة من المفضلة.");
        loadSavedScholarships();
      });
    });
  } catch (err) {
    console.error(err);
    grid.innerHTML = `<p style="color:var(--muted);">تعذر تحميل المنح المحفوظة.</p>`;
  }
}

/* =========================
   الاستشارات
========================= */

async function loadConsultations() {
  const listEl = $("#dashConsultationsList");
  try {
    const q = query(collection(db, "consultations"), where("uid", "==", currentUser.uid));
    const snap = await getDocs(q);
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    $("#statConsultations").textContent = items.length;

    if (!items.length) {
      listEl.innerHTML = `<p style="color:var(--muted);">لم ترسل أي طلب استشارة بعد.</p>`;
      return;
    }

    listEl.innerHTML = items.map(c => {
      const status = c.status || "قيد المراجعة";
      const isDone = status.includes("مكتمل") || status.includes("تم");
      return `
        <div class="consult-item">
          <div class="consult-top">
            <strong>${esc(c.type || "استشارة أكاديمية")}</strong>
            <span class="badge ${isDone ? "done" : ""}">${esc(status)}</span>
          </div>
          <p style="margin:0;font-size:13.5px;color:#475a70;">${esc(c.details || "")}</p>
          ${c.preferredTime ? `<small style="display:block;margin-top:6px;color:var(--muted);">الموعد المفضل: ${esc(c.preferredTime)}</small>` : ""}
          ${c.adminReply ? `<div class="admin-reply-box"><strong>رد الإدارة:</strong> ${esc(c.adminReply)}</div>` : ""}
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error(err);
    listEl.innerHTML = `<p style="color:var(--muted);">تعذر تحميل الاستشارات. تأكد من نشر قواعد Firestore الجديدة.</p>`;
  }
}

/* =========================
   الأحداث والحفظ
========================= */

$("#studentFullProfileForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;

  const payload = { email: currentUser.email || "", updatedAt: serverTimestamp() };
  PROFILE_FIELDS.forEach(key => {
    const input = $("#f_" + key);
    if (input) payload[key] = input.value.trim();
  });

  try {
    await setDoc(doc(db, "users", currentUser.uid), payload, { merge: true });
    if (payload.name) {
      await updateProfile(currentUser, { displayName: payload.name });
    }
    studentData = { ...studentData, ...payload };
    populateUI();
    $("#profileSaveStatus").style.color = "var(--green)";
    $("#profileSaveStatus").textContent = "تم حفظ جميع بياناتك بنجاح.";
    toast("تم حفظ ملفك بنجاح.");
  } catch (err) {
    console.error(err);
    $("#profileSaveStatus").style.color = "var(--red)";
    $("#profileSaveStatus").textContent = "تعذر الحفظ. تأكد من تحديث قواعد Firestore.";
    toast("حدث خطأ أثناء الحفظ.");
  }
});

$("#docsLinksForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;

  const docLinks = {};
  DOC_LINK_FIELDS.forEach(key => {
    docLinks[key] = ($("#doc_" + key)?.value || "").trim();
  });

  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      docLinks,
      updatedAt: serverTimestamp()
    }, { merge: true });
    studentData.docLinks = docLinks;
    toast("تم حفظ روابط المستندات بنجاح.");
  } catch (err) {
    console.error(err);
    toast("تعذر حفظ الروابط.");
  }
});

$("#photoInput")?.addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file || !currentUser) return;
  try {
    toast("جارٍ معالجة الصورة...");
    const photoData = await compressImageToBase64(file);
    await setDoc(doc(db, "users", currentUser.uid), {
      photoData,
      updatedAt: serverTimestamp()
    }, { merge: true });
    studentData.photoData = photoData;
    renderAvatars(photoData, studentData.name);
    toast("تم حفظ صورتك الشخصية بنجاح.");
  } catch (err) {
    console.error(err);
    toast("تعذر رفع الصورة. جرّب صورة أخرى.");
  } finally {
    e.target.value = "";
  }
});

$("#removePhotoBtn")?.addEventListener("click", async () => {
  if (!currentUser) return;
  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      photoData: "",
      updatedAt: serverTimestamp()
    }, { merge: true });
    studentData.photoData = "";
    renderAvatars("", studentData.name);
    toast("تم حذف الصورة الشخصية.");
  } catch (err) {
    console.error(err);
    toast("تعذر حذف الصورة.");
  }
});

$("#dashConsultationForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;

  const type = $("#c_type").value;
  const preferredTime = $("#c_preferredTime").value.trim();
  const details = $("#c_details").value.trim();

  if (!type || !details) return;

  try {
    await addDoc(collection(db, "consultations"), {
      uid: currentUser.uid,
      studentName: studentData.name || currentUser.displayName || "",
      studentEmail: currentUser.email || "",
      studentWhatsapp: studentData.whatsapp || "",
      education: studentData.education || "",
      major: studentData.major || "",
      type,
      preferredTime,
      details,
      status: "قيد المراجعة",
      createdAt: serverTimestamp()
    });
    $("#dashConsultationForm").reset();
    toast("تم إرسال طلب الاستشارة بنجاح.");
    loadConsultations();
  } catch (err) {
    console.error(err);
    toast("تعذر إرسال الطلب. تأكد من قواعد Firestore.");
  }
});

// أزرار النسخ السريع لكل حقل
document.querySelectorAll("[data-copy]").forEach(btn => {
  btn.addEventListener("click", () => {
    const input = $("#" + btn.dataset.copy);
    if (input) copyText(input.value.trim(), "الحقل");
  });
});

// زر نسخ ملخص جميع بيانات الطالب للتقديم السريع
$("#copyAllDataBtn")?.addEventListener("click", () => {
  const lines = [
    `الاسم: ${studentData.name || ""}`,
    `Name (Passport): ${studentData.englishName || ""}`,
    `Email: ${currentUser?.email || ""}`,
    `WhatsApp: ${studentData.whatsapp || ""}`,
    `Date of Birth: ${studentData.birthDate || ""}`,
    `Nationality: ${studentData.nationality || ""}`,
    `Country / City: ${studentData.country || ""} ${studentData.city || ""}`,
    `Passport No: ${studentData.passportNo || ""}`,
    `Education: ${studentData.education || ""} - ${studentData.institution || ""}`,
    `Major & GPA: ${studentData.major || ""} (${studentData.gpa || ""})`,
    `Target: ${studentData.targetDegree || ""} - ${studentData.targetMajor || ""}`,
    `English / Test: ${studentData.englishLevel || ""} ${studentData.languageTest || ""}`,
    `CV Link: ${studentData.docLinks?.cvUrl || ""}`
  ].filter(l => !l.endsWith(": ") && !l.endsWith("()"));
  copyText(lines.join("\n"), "ملخص بياناتك بالكامل");
});

// التنقل والقائمة على الجوال
document.querySelectorAll(".nav-item").forEach(btn => {
  btn.addEventListener("click", () => switchSection(btn.dataset.section));
});

document.querySelectorAll("[data-jump]").forEach(btn => {
  btn.addEventListener("click", () => switchSection(btn.dataset.jump));
});

$("#mobileMenuBtn")?.addEventListener("click", () => {
  $("#sidebar")?.classList.add("open");
  $("#sidebarOverlay")?.classList.add("open");
});

$("#closeSidebarBtn")?.addEventListener("click", closeMobileSidebar);
$("#sidebarOverlay")?.addEventListener("click", closeMobileSidebar);

$("#logoutBtn")?.addEventListener("click", async () => {
  await signOut(auth);
  location.href = "index.html";
});

/* =========================
   التحقق من الجلسة وتحميل البيانات
========================= */

if (firebaseReady) {
  onAuthStateChanged(auth, async user => {
    if (!user) {
      location.href = "index.html";
      return;
    }
    if (user.uid === ADMIN_UID) {
      location.href = "admin.html";
      return;
    }

    currentUser = user;
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      studentData = snap.exists() ? snap.data() : {};
      populateUI();
      loadSavedScholarships();
      loadConsultations();
    } catch (err) {
      console.error(err);
      toast("تعذر تحميل بيانات حسابك. تحقق من قواعد Firestore.");
    }
  });
}
