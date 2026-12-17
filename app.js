import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  doc,
  getDoc,
  setDoc,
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

const $ = s => document.querySelector(s);

const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let scholarships = [];
let banners = [];
let selectedCategory = "";
let currentStudent = null;
let currentStudentProfile = {};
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

/* =========================
   الأدوات العامة
========================= */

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

function getDegrees(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value) return [value];
  return [];
}

/* =========================
   زر حساب الطالب
========================= */

function updateStudentAccountButton(user) {
  const accountButton = $("#studentAccountOpen");
  if (!accountButton) return;

  if (user) {
    accountButton.innerHTML = `
      <span class="student-account-icon" aria-hidden="true">👤</span>
      <span>حسابي</span>
    `;
    accountButton.setAttribute("aria-label", "فتح حسابي");
    accountButton.setAttribute("title", "حسابي");
  } else {
    accountButton.innerHTML = `
      <span class="student-account-icon" aria-hidden="true">👤</span>
      <span>حساب الطالب</span>
    `;
    accountButton.setAttribute("aria-label", "تسجيل حساب الطالب");
    accountButton.setAttribute("title", "حساب الطالب");
  }
}

/* =========================
   تحميل المنح والبنرات
========================= */

function populateCountryFilter() {
  const select = $("#countryFilter");
  if (!select) return;

  const countries = [...new Set(
    scholarships
      .map(s => String(s.country || "").trim())
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, "ar"));

  select.innerHTML =
    `<option value="">كل الدول</option>` +
    countries.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
}

async function loadData() {
  if (!firebaseReady) {
    scholarships = demoScholarships;
    banners = [];
    populateCountryFilter();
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

  populateCountryFilter();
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
  const country = $("#countryFilter")?.value || "";
  const funding = $("#fundingFilter")?.value || "";

  const list = scholarships.filter(s => {
    const degrees = getDegrees(s.degree);

    const categoryMatch =
      !selectedCategory ||
      s.funding === selectedCategory ||
      degrees.includes(selectedCategory);

    const degreeMatch = !degree || degrees.includes(degree);
    const countryMatch = !country || String(s.country || "").trim() === country;
    const fundingMatch = !funding || String(s.funding || "").trim() === funding;

    const searchMatch = !term || [
      s.title,
      s.country,
      s.university,
      degrees.join(" "),
      s.description
    ].join(" ").toLowerCase().includes(term);

    return categoryMatch && degreeMatch && countryMatch && fundingMatch && searchMatch;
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
          <span>${esc(getDegrees(s.degree).join("، "))}</span>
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

function resetAllFilters() {
  selectedCategory = "";
  if ($("#searchInput")) $("#searchInput").value = "";
  if ($("#degreeFilter")) $("#degreeFilter").value = "";
  if ($("#countryFilter")) $("#countryFilter").value = "";
  if ($("#fundingFilter")) $("#fundingFilter").value = "";

  document.querySelectorAll(".chip").forEach(chip => {
    chip.classList.toggle("active", chip.dataset.category === "");
  });

  renderScholarships();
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
   تبويبات الطالب
========================= */

function setAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.authTab === tab);
  });

  $("#studentLoginForm")?.classList.toggle("hidden", tab !== "login");
  $("#studentRegisterForm")?.classList.toggle("hidden", tab !== "register");
}

function setStudentTab(tab) {
  document.querySelectorAll("[data-student-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.studentTab === tab);
  });

  $("#studentProfilePanel")?.classList.toggle("hidden", tab !== "profile");
  $("#studentDocumentsPanel")?.classList.toggle("hidden", tab !== "documents");
  $("#studentConsultationsPanel")?.classList.toggle("hidden", tab !== "consultations");

  if (tab === "consultations" && currentStudent) {
    loadStudentConsultations();
  }
}

/* =========================
   الملف الشخصي
========================= */

async function loadStudentProfile(user) {
  const profileRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(profileRef);
  const profile = snapshot.exists() ? snapshot.data() : {};
  currentStudentProfile = profile;

  if ($("#studentProfileName")) $("#studentProfileName").value = profile.name || user.displayName || "";
  if ($("#studentProfileEmail")) $("#studentProfileEmail").value = user.email || "";
  if ($("#studentProfileWhatsapp")) $("#studentProfileWhatsapp").value = profile.whatsapp || "";
  if ($("#studentProfileCountry")) $("#studentProfileCountry").value = profile.country || "";
  if ($("#studentProfileEducation")) $("#studentProfileEducation").value = profile.education || "";
  if ($("#studentProfileMajor")) $("#studentProfileMajor").value = profile.major || "";

  if ($("#studentWelcome")) {
    $("#studentWelcome").textContent = "مرحباً " + (profile.name || user.displayName || "بالطالب");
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
    await setDoc(doc(db, "users", currentStudent.uid), profile, { merge: true });
    currentStudentProfile = { ...currentStudentProfile, ...profile };

    if (profile.name) {
      await updateProfile(currentStudent, { displayName: profile.name });
    }

    showMessage("#studentProfileMessage", "تم حفظ بياناتك بنجاح.", true);
    if ($("#studentWelcome")) {
      $("#studentWelcome").textContent = "مرحباً " + profile.name;
    }
  } catch (error) {
    console.error(error);
    showMessage("#studentProfileMessage", "تعذر حفظ البيانات. تحقق من قواعد Firestore.");
  }
}

/* =========================
   استشارات الطالب
========================= */

async function loadStudentConsultations() {
  const container = $("#studentConsultationsList");
  if (!container || !currentStudent) return;

  container.innerHTML = `<p class="muted">جارٍ تحميل استشاراتك...</p>`;

  try {
    const q = query(collection(db, "consultations"), where("uid", "==", currentStudent.uid));
    const snap = await getDocs(q);
    const items = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    if (!items.length) {
      container.innerHTML = `<p class="muted">لم ترسل أي طلب استشارة بعد.</p>`;
      return;
    }

    container.innerHTML = items.map(c => {
      const status = c.status || "قيد المراجعة";
      const isDone = status.includes("مكتمل") || status.includes("تم");
      return `
        <div class="student-consultation-card">
          <div class="student-consultation-head">
            <strong>${esc(c.type || "استشارة أكاديمية")}</strong>
            <span class="consult-status-badge ${isDone ? "done" : ""}">${esc(status)}</span>
          </div>
          <p>${esc(c.details || "")}</p>
          ${c.adminReply ? `<p style="color:#1767b2;font-weight:700;">رد الإدارة: ${esc(c.adminReply)}</p>` : ""}
        </div>
      `;
    }).join("");
  } catch (error) {
    console.error(error);
    container.innerHTML = `<p class="muted">تعذر تحميل الاستشارات. تأكد من تحديث قواعد Firestore.</p>`;
  }
}

async function submitConsultation(event) {
  event.preventDefault();
  if (!requireFirebase()) return;

  if (!currentStudent) {
    showMessage("#consultationMessage", "يجب تسجيل الدخول إلى حساب الطالب أولاً.");
    setAuthTab("login");
    openModal("studentAuthModal");
    return;
  }

  const type = $("#consultationType").value;
  const education = $("#consultationEducation").value;
  const major = $("#consultationMajor").value.trim();
  const preferredTime = $("#consultationPreferredTime").value.trim();
  const details = $("#consultationDetails").value.trim();

  if (!type || !education || !major || !details) {
    showMessage("#consultationMessage", "يرجى تعبئة جميع الحقول المطلوبة.");
    return;
  }

  try {
    await addDoc(collection(db, "consultations"), {
      uid: currentStudent.uid,
      studentName: currentStudentProfile.name || currentStudent.displayName || "",
      studentEmail: currentStudent.email || "",
      studentWhatsapp: currentStudentProfile.whatsapp || "",
      type,
      education,
      major,
      preferredTime,
      details,
      status: "قيد المراجعة",
      createdAt: serverTimestamp()
    });

    $("#consultationForm").reset();
    showMessage("#consultationMessage", "تم إرسال طلب الاستشارة بنجاح.", true);
    toast("تم إرسال طلب الاستشارة بنجاح.");
    setTimeout(() => closeModal("consultationModal"), 900);
    loadStudentConsultations();
  } catch (error) {
    console.error(error);
    showMessage("#consultationMessage", "تعذر إرسال الطلب. تأكد من قواعد Firestore.");
  }
}

/* =========================
   إنشاء حساب ودخول وخروج الطالب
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

  if (password.length < 8) {
    showMessage("#studentRegisterMessage", "كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
    return;
  }

  if (password !== confirmPassword) {
    showMessage("#studentRegisterMessage", "كلمتا المرور غير متطابقتين.");
    return;
  }

  const whatsapp = countryCode + whatsappNumber.replace(/\D/g, "");

  try {
    await setPersistence(auth, browserLocalPersistence);
    const credential = await createUserWithEmailAndPassword(auth, email, password);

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

    $("#studentRegisterForm").reset();
    closeModal("studentAuthModal");
    openModal("studentDashboardModal");
    toast("تم إنشاء حسابك بنجاح.");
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
    const credential = await signInWithEmailAndPassword(auth, email, password);

    if (credential.user.uid === ADMIN_UID) {
      await signOut(auth);
      showMessage("#studentLoginMessage", "هذا حساب المدير. استخدم صفحة دخول الإدارة.");
      return;
    }

    $("#studentLoginForm").reset();
    closeModal("studentAuthModal");
    openModal("studentDashboardModal");
    toast("تم تسجيل الدخول بنجاح.");
  } catch (error) {
    console.error(error);
    showMessage("#studentLoginMessage", "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
  }
}

async function logoutStudent() {
  try {
    await signOut(auth);
    currentStudent = null;
    currentStudentProfile = {};
    studentDocuments = [];
    updateStudentAccountButton(null);
    closeModal("studentDashboardModal");
    toast("تم تسجيل الخروج.");
  } catch (error) {
    console.error(error);
    toast("تعذر تسجيل الخروج.");
  }
}

async function updateStudentInterface(user) {
  currentStudent = user;
  updateStudentAccountButton(user);
  if (!user) return;

  try {
    await loadStudentProfile(user);
    await loadStudentDocuments();
    await loadStudentConsultations();
  } catch (error) {
    console.error(error);
    toast("تعذر تحميل بيانات حسابك.");
  }
}

/* =========================
   المستندات (سيتم تطويرها حسب طلبك بالخطوة القادمة)
========================= */

async function loadStudentDocuments() {
  studentDocuments = [];
  renderStudentDocuments();
}

function renderStudentDocuments() {
  const container = $("#studentDocumentsList");
  if (!container) return;

  container.innerHTML = `
    <div class="documents-coming-soon">
      <strong>مستودع مستنداتك قيد التجهيز</strong>
      <p>ستتمكن قريباً من حفظ سيرتك الذاتية وشهاداتك ورسائل التوصية في حسابك.</p>
    </div>
  `;
}

async function uploadStudentDocument(event) {
  event.preventDefault();
  toast("جارٍ تجهيز نظام المستندات.");
}

/* =========================
   تجهيز مستندات المنحة
========================= */

function openScholarshipApplication(scholarshipId) {
  const scholarship = scholarships.find(s => s.id === scholarshipId);
  if (!scholarship) return;

  if (!currentStudent) {
    toast("سجل الدخول إلى حساب الطالب أولاً.");
    setAuthTab("login");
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
  openModal("scholarshipApplyModal");
}

/* =========================
   البحث والتصفية
========================= */

$("#searchForm")?.addEventListener("submit", event => {
  event.preventDefault();
  renderScholarships();
});

$("#degreeFilter")?.addEventListener("change", renderScholarships);
$("#countryFilter")?.addEventListener("change", renderScholarships);
$("#fundingFilter")?.addEventListener("change", renderScholarships);
$("#searchInput")?.addEventListener("input", renderScholarships);
$("#resetSearch")?.addEventListener("click", resetAllFilters);
$("#emptyResetSearch")?.addEventListener("click", resetAllFilters);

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
    if ($("#degreeFilter")) $("#degreeFilter").value = selectedCategory;
    renderScholarships();
  });
});

/* =========================
   القائمة وفتح وإغلاق النوافذ
========================= */

$("#menuToggle")?.addEventListener("click", () => {
  $("#mainNav")?.classList.toggle("open");
});

$("#loginOpen")?.addEventListener("click", () => openModal("loginModal"));

$("#studentAccountOpen")?.addEventListener("click", () => {
  if (currentStudent) {
    setStudentTab("profile");
    openModal("studentDashboardModal");
  } else {
    setAuthTab("login");
    openModal("studentAuthModal");
  }
});

$("#consultationOpen")?.addEventListener("click", () => {
  if (!currentStudent) {
    toast("سجل الدخول إلى حساب الطالب لطلب استشارة.");
    setAuthTab("login");
    openModal("studentAuthModal");
    return;
  }
  openModal("consultationModal");
});

$("#newConsultationFromAccount")?.addEventListener("click", () => {
  closeModal("studentDashboardModal");
  openModal("consultationModal");
});

// إغلاق بزر X
document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});

// إغلاق أي نافذة بالضغط على الشاشة خارج النافذة مباشرة
document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.classList.add("hidden");
    }
  });
});

// إغلاق أي نافذة مفتوحة بزر Escape من الكيبورد
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    document.querySelectorAll(".modal:not(.hidden)").forEach(modal => {
      modal.classList.add("hidden");
    });
  }
});

/* =========================
   تسجيل دخول المدير
========================= */

$("#loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!requireFirebase()) {
    showMessage("#loginMessage", "أكمل إعداد Firebase أولاً.");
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

/* =========================
   ربط نماذج الطالب والاستشارات
========================= */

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
$("#consultationForm")?.addEventListener("submit", submitConsultation);
$("#studentLogoutBtn")?.addEventListener("click", logoutStudent);
$("#saveScholarshipDocumentsBtn")?.addEventListener("click", () => toast("تم حفظ الملاحظة."));

$("#scholarshipGrid")?.addEventListener("click", event => {
  const button = event.target.closest(".apply-scholarship-btn");
  if (!button) return;
  openScholarshipApplication(button.dataset.id);
});

if ($("#year")) $("#year").textContent = new Date().getFullYear();

updateStudentAccountButton(null);

if (firebaseReady) {
  onAuthStateChanged(auth, user => {
    if (user && user.uid !== ADMIN_UID) {
      updateStudentInterface(user);
    } else {
      currentStudent = null;
      currentStudentProfile = {};
      studentDocuments = [];
      updateStudentAccountButton(null);
      closeModal("studentDashboardModal");
    }
  });
}

loadData();
