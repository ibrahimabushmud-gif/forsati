
import { db, auth, storage, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  orderBy,
  limit,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  ref,
  uploadBytes,
  getBlob,
  deleteObject,
  getMetadata
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const $ = s => document.querySelector(s);

const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let scholarships = [];
let banners = [];
let selectedCategory = "";
let currentStudent = null;
let studentDocuments = [];
let selectedApplyDocuments = new Set();

const demoScholarships = [
  {
    id: "demo1",
    title: "منحة الحكومة التركية",
    country: "تركيا",
    university: "جامعات تركية",
    degree: "بكالوريوس",
    funding: "ممولة بالكامل",
    deadline: "2027-02-20",
    description: "فرصة للطلاب الدوليين للدراسة في الجامعات التركية.",
    requirements: "شهادة الثانوية، كشف علامات، جواز سفر، رسالة دافع.",
    language: "تختلف حسب البرنامج",
    applyUrl: "https://www.turkiyeburslari.gov.tr/",
    image: "",
    status: "مفتوحة"
  },
  {
    id: "demo2",
    title: "منح إيراسموس موندوس",
    country: "دول الاتحاد الأوروبي",
    university: "جامعات أوروبية متعددة",
    degree: "ماجستير",
    funding: "ممولة بالكامل",
    deadline: "2027-01-15",
    description: "برامج ماجستير مشتركة في جامعات أوروبية.",
    requirements: "شهادة بكالوريوس، سيرة ذاتية، رسالة دافع، توصيات.",
    language: "حسب البرنامج",
    applyUrl: "https://erasmus-plus.ec.europa.eu/",
    image: "",
    status: "مفتوحة"
  },
  {
    id: "demo3",
    title: "منحة جامعة دولية للبحث",
    country: "متعدد",
    university: "جامعات متعددة",
    degree: "دكتوراه",
    funding: "تمويل جزئي",
    deadline: "2027-03-01",
    description: "فرص بحثية لطلبة الدكتوراه في مجالات متنوعة.",
    requirements: "شهادة ماجستير ومقترح بحثي.",
    language: "حسب الجامعة",
    applyUrl: "https://www.scholarshipportal.com/",
    image: "",
    status: "مفتوحة"
  }
];

const documentTypes = {
  cv: "السيرة الذاتية CV",
  motivation: "رسالة الدافع",
  recommendation: "رسالة التوصية",
  passport: "جواز السفر أو الهوية",
  certificate: "الشهادة الجامعية",
  transcript: "كشف العلامات",
  english: "IELTS أو TOEFL",
  courses: "شهادات الدورات والخبرات",
  other: "مستند آخر"
};

function toast(message) {
  const element = $("#toast");
  if (!element) return;
  element.textContent = message;
  element.classList.add("show");
  setTimeout(() => element.classList.remove("show"), 3000);
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showMessage(selector, message, success = false) {
  const element = $(selector);
  if (!element) return;
  element.textContent = message;
  element.style.color = success ? "#16834a" : "#c0392b";
}

function openModal(id) {
  const element = $("#" + id);
  if (element) element.classList.remove("hidden");
}

function closeModal(id) {
  const element = $("#" + id);
  if (element) element.classList.add("hidden");
}

function requireFirebase() {
  if (!firebaseReady) {
    toast("يجب إكمال إعداد Firebase أولاً.");
    return false;
  }
  return true;
}

/* =========================
   تحميل المنح والبنرات
========================= */

async function loadData() {
  if (!firebaseReady) {
    scholarships = demoScholarships;
    banners = [];
    renderScholarships();
    renderBanners();

    if ($("#heroScholarshipCount")) {
      $("#heroScholarshipCount").textContent = scholarships.length;
    }
    return;
  }

  try {
    const [scholarshipSnapshot, bannerSnapshot] = await Promise.all([
      getDocs(query(
        collection(db, "scholarships"),
        orderBy("createdAt", "desc"),
        limit(60)
      )),
      getDocs(query(
        collection(db, "banners"),
        orderBy("order", "asc")
      ))
    ]);

    scholarships = scholarshipSnapshot.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    banners = bannerSnapshot.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

  } catch (error) {
    console.error(error);
    scholarships = demoScholarships;
    banners = [];
    toast("تعذر تحميل البيانات. تحقق من Firebase.");
  }

  renderScholarships();
  renderBanners();

  if ($("#heroScholarshipCount")) {
    $("#heroScholarshipCount").textContent = scholarships.length;
  }
}

function renderScholarships() {
  const grid = $("#scholarshipGrid");
  if (!grid) return;

  const term = ($("#searchInput")?.value || "").trim().toLowerCase();
  const degree = $("#degreeFilter")?.value || "";

  const list = scholarships.filter(s => {
    const categoryMatch =
      !selectedCategory ||
      s.funding === selectedCategory ||
      s.degree === selectedCategory;

    const degreeMatch = !degree || s.degree === degree;

    const searchMatch = !term || [
      s.title,
      s.country,
      s.university,
      s.degree,
      s.description
    ].join(" ").toLowerCase().includes(term);

    return categoryMatch && degreeMatch && searchMatch;
  });

  grid.innerHTML = list.map(s => `
    <article class="scholarship-card">
      <div class="scholarship-image"
        style="${s.image ? `background-image:url('${esc(s.image)}')` : ""}">
        <span>${esc(s.funding || "فرصة تعليمية")}</span>
        <b>🎓</b>
      </div>

      <div class="scholarship-content">
        <div class="card-meta">
          <span>🌍 ${esc(s.country || "دولي")}</span>
          <span>${esc(s.degree || "")}</span>
        </div>

        <h3>${esc(s.title)}</h3>
        <p>${esc(s.university || "جهة مانحة")}</p>

        <div class="card-deadline">
          <span>آخر موعد للتقديم</span>
          <strong>${esc(s.deadline || "راجع الموقع الرسمي")}</strong>
        </div>

        <a class="card-link"
          href="${esc(s.applyUrl || "#")}"
          target="_blank"
          rel="noopener">
          تفاصيل وطريقة التقديم ←
        </a>

        <button type="button"
          class="details-button apply-scholarship-btn"
          data-id="${esc(s.id)}">
          تجهيز مستندات المنحة
        </button>
      </div>
    </article>
  `).join("");

  if ($("#emptyState")) {
    $("#emptyState").classList.toggle("hidden", list.length !== 0);
  }
}

function renderBanners() {
  const element = $("#bannerSlider");
  if (!element) return;

  const activeBanners = banners.filter(b => b.active !== false);

  if (!activeBanners.length) {
    element.innerHTML = `
      <div class="banner-placeholder">
        <span>مساحة البنرات الإعلانية</span>
        <small>يمكن لمدير الموقع إضافة البنرات من لوحة الإدارة</small>
      </div>
    `;

    if ($("#bannerDots")) $("#bannerDots").innerHTML = "";
    return;
  }

  element.innerHTML = activeBanners.map(b => `
    <a class="banner-slide"
      href="${esc(b.link || "#")}"
      target="${b.link ? "_blank" : "_self"}"
      rel="noopener"
      style="background-image:url('${esc(b.image || "")}')">
      <span>${esc(b.title || "فرصة مميزة")}</span>
    </a>
  `).join("");

  if ($("#bannerDots")) {
    $("#bannerDots").innerHTML = activeBanners
      .map((_, i) => `<i class="${i === 0 ? "active" : ""}"></i>`)
      .join("");
  }
}

/* =========================
   أدوات حساب الطالب
========================= */

function setAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.authTab === tab);
  });

  if ($("#studentLoginForm")) {
    $("#studentLoginForm").classList.toggle("hidden", tab !== "login");
  }

  if ($("#studentRegisterForm")) {
    $("#studentRegisterForm").classList.toggle("hidden", tab !== "register");
  }
}

function setStudentTab(tab) {
  document.querySelectorAll("[data-student-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.studentTab === tab);
  });

  if ($("#studentProfilePanel")) {
    $("#studentProfilePanel").classList.toggle("hidden", tab !== "profile");
  }

  if ($("#studentDocumentsPanel")) {
    $("#studentDocumentsPanel").classList.toggle("hidden", tab !== "documents");
  }
}

async function loadStudentProfile(user) {
  const profileRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(profileRef);

  let profile = {};

  if (snapshot.exists()) {
    profile = snapshot.data();
  }

  if ($("#studentProfileName")) {
    $("#studentProfileName").value = profile.name || user.displayName || "";
  }

  if ($("#studentProfileEmail")) {
    $("#studentProfileEmail").value = user.email || "";
  }

  if ($("#studentProfileWhatsapp")) {
    $("#studentProfileWhatsapp").value = profile.whatsapp || "";
  }

  if ($("#studentProfileCountry")) {
    $("#studentProfileCountry").value = profile.country || "";
  }

  if ($("#studentProfileEducation")) {
    $("#studentProfileEducation").value = profile.education || "";
  }

  if ($("#studentProfileMajor")) {
    $("#studentProfileMajor").value = profile.major || "";
  }

  if ($("#studentWelcome")) {
    $("#studentWelcome").textContent =
      "مرحباً " + (profile.name || user.displayName || "بالطالب");
  }

  if ($("#studentAccountStatus")) {
    $("#studentAccountStatus").textContent = "حسابك نشط";
  }
}

async function saveStudentProfile(event) {
  event.preventDefault();

  if (!currentStudent) return;

  const profile = {
    name: $("#studentProfileName").value.trim(),
    email: currentStudent.email || "",
    whatsapp: $("#studentProfileWhatsapp").value.trim(),
    country: $("#studentProfileCountry").value.trim(),
    education: $("#studentProfileEducation").value.trim(),
    major: $("#studentProfileMajor").value.trim(),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(
      doc(db, "users", currentStudent.uid),
      profile,
      { merge: true }
    );

    if (profile.name) {
      await updateProfile(currentStudent, {
        displayName: profile.name
      });
    }

    showMessage(
      "#studentProfileMessage",
      "تم حفظ بياناتك بنجاح.",
      true
    );

    if ($("#studentWelcome")) {
      $("#studentWelcome").textContent = "مرحباً " + profile.name;
    }

  } catch (error) {
    console.error(error);
    showMessage("#studentProfileMessage", "تعذر حفظ البيانات.");
  }
}

/* =========================
   التسجيل والدخول
========================= */

async function registerStudent(event) {
  event.preventDefault();

  if (!requireFirebase()) return;

  const name = $("#studentRegisterName").value.trim();
  const email = $("#studentRegisterEmail").value.trim();
  const countryCode = $("#studentWhatsappCode").value;
  const whatsappNumber = $("#studentWhatsappNumber").value.trim();
  const password = $("#studentRegisterPassword").value;
  const confirmPassword = $("#studentRegisterConfirm").value;

  if (!name || !email || !whatsappNumber || !password) {
    showMessage("#studentRegisterMessage", "يرجى تعبئة جميع الحقول.");
    return;
  }

  if (password.length < 6) {
    showMessage("#studentRegisterMessage", "كلمة المرور يجب أن تكون 6 أحرف على الأقل.");
    return;
  }

  if (password !== confirmPassword) {
    showMessage("#studentRegisterMessage", "كلمتا المرور غير متطابقتين.");
    return;
  }

  const whatsapp = countryCode + whatsappNumber.replace(/\D/g, "");

  try {
    await setPersistence(auth, browserLocalPersistence);

    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await updateProfile(credential.user, { displayName: name });

    await setDoc(doc(db, "users", credential.user.uid), {
      name,
      email,
      whatsapp,
      country: "",
      education: "",
      major: "",
      createdAt: serverTimestamp()
    });

    showMessage(
      "#studentRegisterMessage",
      "تم إنشاء حسابك بنجاح.",
      true
    );

    $("#studentRegisterForm").reset();
    closeModal("studentAuthModal");
    openModal("studentDashboardModal");

  } catch (error) {
    console.error(error);

    let message = "تعذر إنشاء الحساب.";

    if (error.code === "auth/email-already-in-use") {
      message = "هذا البريد مسجل مسبقاً. سجل الدخول بدلاً من إنشاء حساب جديد.";
    } else if (error.code === "auth/invalid-email") {
      message = "البريد الإلكتروني غير صحيح.";
    } else if (error.code === "auth/weak-password") {
      message = "كلمة المرور ضعيفة.";
    }

    showMessage("#studentRegisterMessage", message);
  }
}

async function loginStudent(event) {
  event.preventDefault();

  if (!requireFirebase()) return;

  const email = $("#studentLoginEmail").value.trim();
  const password = $("#studentLoginPassword").value;

  try {
    await setPersistence(auth, browserLocalPersistence);

    await signInWithEmailAndPassword(auth, email, password);

    showMessage("#studentLoginMessage", "تم تسجيل الدخول بنجاح.", true);
    $("#studentLoginForm").reset();
    closeModal("studentAuthModal");
    openModal("studentDashboardModal");

  } catch (error) {
    console.error(error);
    showMessage(
      "#studentLoginMessage",
      "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور."
    );
  }
}

async function logoutStudent() {
  try {
    await signOut(auth);
    currentStudent = null;
    studentDocuments = [];
    closeModal("studentDashboardModal");
    toast("تم تسجيل الخروج.");
  } catch (error) {
    console.error(error);
    toast("تعذر تسجيل الخروج.");
  }
}

function updateStudentInterface(user) {
  currentStudent = user;

  const accountButton = $("#studentAccountOpen");

  if (accountButton) {
    accountButton.textContent = user ? "حسابي" : "حساب الطالب";
  }

  if (user) {
    closeModal("studentAuthModal");
    loadStudentProfile(user)
      .then(loadStudentDocuments)
      .then(() => {
        if ($("#studentWelcome")) {
          openModal("studentDashboardModal");
        }
      })
      .catch(error => {
        console.error(error);
        toast("تعذر تحميل بيانات حسابك.");
      });
  }
}

/* =========================
   مستودع مستندات الطالب
========================= */

function validateDocument(file) {
  if (!file) return "اختر ملفاً أولاً.";

  if (file.size > 10 * 1024 * 1024) {
    return "حجم الملف يجب ألا يتجاوز 10 ميجابايت.";
  }

  const allowedExtensions = /\.(pdf|doc|docx|jpg|jpeg|png|webp)$/i;

  if (!allowedExtensions.test(file.name)) {
    return "نوع الملف غير مدعوم. استخدم PDF أو Word أو صورة.";
  }

  return "";
}

async function loadStudentDocuments() {
  if (!currentStudent) return;

  const documentsRef = collection(
    db,
    "users",
    currentStudent.uid,
    "documents"
  );

  const snapshot = await getDocs(documentsRef);

  studentDocuments = snapshot.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  renderStudentDocuments();
}

function renderStudentDocuments() {
  const container = $("#studentDocumentsList");
  if (!container) return;

  if (!studentDocuments.length) {
    container.innerHTML = "<p>لم تقم بإضافة أي مستند حتى الآن.</p>";
    return;
  }

  container.innerHTML = studentDocuments.map(document => `
    <div class="student-document-item">
      <div class="student-document-info">
        <strong>${esc(document.title || documentTypes[document.type] || "مستند")}</strong>
        <small>${esc(document.fileName || "")}</small>
        <small>${esc(document.typeLabel || "")}</small>
      </div>

      <div class="student-document-actions">
        <button type="button" data-document-view="${esc(document.id)}">عرض</button>
        <button type="button" data-document-download="${esc(document.id)}">تنزيل</button>
        <button type="button" data-document-delete="${esc(document.id)}">حذف</button>
      </div>
    </div>
  `).join("");
}

async function uploadStudentDocument(event) {
  event.preventDefault();

  if (!requireFirebase() || !currentStudent) return;

  const type = $("#studentDocumentType").value;
  const title = $("#studentDocumentTitle").value.trim();
  const file = $("#studentDocumentFile").files[0];

  const validationError = validateDocument(file);

  if (validationError) {
    showMessage("#studentDocumentMessage", validationError);
    return;
  }

  if (!type) {
    showMessage("#studentDocumentMessage", "اختر نوع المستند.");
    return;
  }

  const documentId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath =
    `users/${currentStudent.uid}/documents/${documentId}_${safeFileName}`;

  const fileRef = ref(storage, storagePath);

  try {
    await uploadBytes(fileRef, file, {
      contentType: file.type || "application/octet-stream"
    });

    await setDoc(
      doc(db, "users", currentStudent.uid, "documents", documentId),
      {
        type,
        typeLabel: documentTypes[type] || "مستند",
        title: title || documentTypes[type] || file.name,
        fileName: file.name,
        storagePath,
        contentType: file.type || "",
        size: file.size,
        createdAt: serverTimestamp()
      }
    );

    $("#studentDocumentForm").reset();

    showMessage(
      "#studentDocumentMessage",
      "تم رفع المستند وحفظه في حسابك.",
      true
    );

    await loadStudentDocuments();

  } catch (error) {
    console.error(error);

    try {
      await deleteObject(fileRef);
    } catch (_) {}

    showMessage(
      "#studentDocumentMessage",
      "تعذر رفع المستند. تحقق من قواعد Firebase Storage وFirestore."
    );
  }
}

async function getPrivateDocumentBlob(document) {
  if (!currentStudent || !document.storagePath) {
    throw new Error("المستند غير متاح.");
  }

  const fileRef = ref(storage, document.storagePath);
  const blob = await getBlob(fileRef);

  return blob;
}

async function viewOrDownloadDocument(documentId, download = false) {
  const document = studentDocuments.find(d => d.id === documentId);
  if (!document) return;

  try {
    const blob = await getPrivateDocumentBlob(document);
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;

    if (download) {
      link.download = document.fileName || "document";
    } else {
      link.target = "_blank";
      link.rel = "noopener";
    }

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);

  } catch (error) {
    console.error(error);
    toast("تعذر فتح المستند. قد تحتاج إلى إعداد CORS في Firebase Storage.");
  }
}

async function deleteStudentDocument(documentId) {
  if (!currentStudent) return;

  const document = studentDocuments.find(d => d.id === documentId);
  if (!document) return;

  if (!confirm("هل أنت متأكد من حذف هذا المستند نهائياً؟")) return;

  try {
    await deleteObject(ref(storage, document.storagePath));

    await deleteDoc(
      doc(db, "users", currentStudent.uid, "documents", documentId)
    );

    await loadStudentDocuments();
    toast("تم حذف المستند.");

  } catch (error) {
    console.error(error);
    toast("تعذر حذف المستند.");
  }
}

/* =========================
   تجهيز مستندات المنحة
========================= */

function openScholarshipApplication(scholarshipId) {
  const scholarship = scholarships.find(s => s.id === scholarshipId);
  if (!scholarship) return;

  if (!currentStudent) {
    toast("سجل الدخول إلى حساب الطالب أولاً.");
    openModal("studentAuthModal");
    return;
  }

  if ($("#applyScholarshipTitle")) {
    $("#applyScholarshipTitle").textContent = scholarship.title;
  }

  const requirements = String(scholarship.requirements || "")
    .split(/[,،\n]/)
    .map(item => item.trim())
    .filter(Boolean);

  if ($("#applyRequiredDocuments")) {
    $("#applyRequiredDocuments").innerHTML = requirements.length
      ? requirements.map(item => `<li>${esc(item)}</li>`).join("")
      : "<li>راجع شروط المنحة في موقعها الرسمي.</li>";
  }

  selectedApplyDocuments.clear();
  renderApplyDocuments();

  if ($("#applyDocumentsMessage")) {
    $("#applyDocumentsMessage").textContent =
      "حدد المستندات المحفوظة التي تريد تجهيزها لهذه المنحة.";
  }

  openModal("scholarshipApplyModal");
}

function renderApplyDocuments() {
  const container = $("#applySavedDocuments");
  if (!container) return;

  if (!studentDocuments.length) {
    container.innerHTML = "<p>لا توجد مستندات محفوظة. أضف مستنداتك من حساب الطالب.</p>";
    return;
  }

  container.innerHTML = studentDocuments.map(document => `
    <label class="apply-document-option">
      <input type="checkbox"
        value="${esc(document.id)}"
        data-apply-document>
      <span>${esc(document.title || document.fileName)}</span>
    </label>
  `).join("");
}

async function saveScholarshipDocumentSelection() {
  if (!currentStudent) return;

  selectedApplyDocuments = new Set(
    [...document.querySelectorAll("[data-apply-document]:checked")]
      .map(input => input.value)
  );

  try {
    await setDoc(
      doc(db, "users", currentStudent.uid, "applications", "last-selection"),
      {
        documentIds: [...selectedApplyDocuments],
        updatedAt: serverTimestamp()
      }
    );

    showMessage(
      "#applyDocumentsMessage",
      "تم حفظ اختيارك. لم يتم إرسال المستندات إلى الجامعة.",
      true
    );

  } catch (error) {
    console.error(error);
    showMessage("#applyDocumentsMessage", "تعذر حفظ اختيار المستندات.");
  }
}

/* =========================
   ربط الأحداث
========================= */

$("#searchForm")?.addEventListener("submit", event => {
  event.preventDefault();
  renderScholarships();
});

$("#categoryChips")?.addEventListener("click", event => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;

  selectedCategory = button.dataset.category;

  document.querySelectorAll(".chip").forEach(chip => {
    chip.classList.toggle("active", chip === button);
  });

  renderScholarships();
});

document.querySelectorAll(".category-card").forEach(card => {
  card.addEventListener("click", () => {
    selectedCategory = card.dataset.degree;
    if ($("#degreeFilter")) {
      $("#degreeFilter").value = selectedCategory;
    }
    renderScholarships();
  });
});

$("#menuToggle")?.addEventListener("click", () => {
  $("#mainNav")?.classList.toggle("open");
});

$("#loginOpen")?.addEventListener("click", () => {
  openModal("loginModal");
});

$("#studentAccountOpen")?.addEventListener("click", () => {
  if (currentStudent) {
    openModal("studentDashboardModal");
  } else {
    setAuthTab("login");
    openModal("studentAuthModal");
  }
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});

$("#loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!requireFirebase()) {
    showMessage(
      "#loginMessage",
      "أكمل إعداد Firebase أولاً، ثم سجّل الدخول من صفحة admin.html."
    );
    return;
  }

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      $("#adminEmail").value,
      $("#adminPassword").value
    );

    if (credential.user.uid !== ADMIN_UID) {
      await signOut(auth);
      showMessage("#loginMessage", "هذا الحساب ليس حساب مدير الموقع.");
      return;
    }

    location.href = "admin.html";

  } catch (error) {
    console.error(error);
    showMessage("#loginMessage", "تحقق من البريد الإلكتروني وكلمة المرور.");
  }
});

document.querySelectorAll("[data-auth-tab]").forEach(button => {
  button.addEventListener("click", () => setAuthTab(button.dataset.authTab));
});

document.querySelectorAll("[data-student-tab]").forEach(button => {
  button.addEventListener("click", () => setStudentTab(button.dataset.studentTab));
});

$("#studentRegisterForm")?.addEventListener("submit", registerStudent);
$("#studentLoginForm")?.addEventListener("submit", loginStudent);
$("#studentProfileForm")?.addEventListener("submit", saveStudentProfile);
$("#studentDocumentForm")?.addEventListener("submit", uploadStudentDocument);
$("#studentLogoutBtn")?.addEventListener("click", logoutStudent);
$("#saveScholarshipDocumentsBtn")?.addEventListener("click", saveScholarshipDocumentSelection);

$("#scholarshipGrid")?.addEventListener("click", event => {
  const button = event.target.closest(".apply-scholarship-btn");
  if (!button) return;

  openScholarshipApplication(button.dataset.id);
});

$("#studentDocumentsList")?.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-document-view]");
  const downloadButton = event.target.closest("[data-document-download]");
  const deleteButton = event.target.closest("[data-document-delete]");

  if (viewButton) {
    viewOrDownloadDocument(viewButton.dataset.documentView, false);
  }

  if (downloadButton) {
    viewOrDownloadDocument(downloadButton.dataset.documentDownload, true);
  }

  if (deleteButton) {
    deleteStudentDocument(deleteButton.dataset.documentDelete);
  }
});

$("#year").textContent = new Date().getFullYear();

/* =========================
   مراقبة حالة الحساب
========================= */

if (firebaseReady) {
  onAuthStateChanged(auth, user => {
    if (user && user.uid !== ADMIN_UID) {
      updateStudentInterface(user);
    } else {
      currentStudent = null;

      if ($("#studentAccountOpen")) {
        $("#studentAccountOpen").textContent = "حساب الطالب";
      }

      if ($("#studentDashboardModal")) {
        closeModal("studentDashboardModal");
      }
    }
  });
}

/* تشغيل الموقع */
loadData();
