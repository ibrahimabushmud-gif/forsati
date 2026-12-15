import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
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
    const degrees = getDegrees(s.degree);

    const categoryMatch =
      !selectedCategory ||
      s.funding === selectedCategory ||
      degrees.includes(selectedCategory);

    const degreeMatch =
      !degree || degrees.includes(degree);

    const searchMatch = !term || [
      s.title,
      s.country,
      s.university,
      degrees.join(" "),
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

    if ($("#bannerDots")) {
      $("#bannerDots").innerHTML = "";
    }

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
    button.classList.toggle(
      "active",
      button.dataset.authTab === tab
    );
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
    button.classList.toggle(
      "active",
      button.dataset.studentTab === tab
    );
  });

  if ($("#studentProfilePanel")) {
    $("#studentProfilePanel").classList.toggle("hidden", tab !== "profile");
  }

  if ($("#studentDocumentsPanel")) {
    $("#studentDocumentsPanel").classList.toggle("hidden", tab !== "documents");
  }
}

/* =========================
   الملف الشخصي
========================= */

async function loadStudentProfile(user) {
  const profileRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(profileRef);

  const profile = snapshot.exists() ? snapshot.data() : {};

  if ($("#studentProfileName")) {
    $("#studentProfileName").value =
      profile.name || user.displayName || "";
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

    showMessage(
      "#studentProfileMessage",
      "تعذر حفظ البيانات. تحقق من قواعد Firestore."
    );
  }
}

/* =========================
   إنشاء حساب طالب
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
    showMessage(
      "#studentRegisterMessage",
      "يرجى تعبئة جميع الحقول."
    );
    return;
  }

  if (password.length < 6) {
    showMessage(
      "#studentRegisterMessage",
      "كلمة المرور يجب أن تكون 6 أحرف على الأقل."
    );
    return;
  }

  if (password !== confirmPassword) {
    showMessage(
      "#studentRegisterMessage",
      "كلمتا المرور غير متطابقتين."
    );
    return;
  }

  const whatsapp =
    countryCode + whatsappNumber.replace(/\D/g, "");

  try {
    await setPersistence(auth, browserLocalPersistence);

    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await updateProfile(credential.user, {
      displayName: name
    });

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

/* =========================
   تسجيل دخول الطالب
========================= */

async function loginStudent(event) {
  event.preventDefault();

  if (!requireFirebase()) return;

  const email = $("#studentLoginEmail").value.trim();
  const password = $("#studentLoginPassword").value;

  try {
    await setPersistence(auth, browserLocalPersistence);

    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    if (credential.user.uid === ADMIN_UID) {
      await signOut(auth);

      showMessage(
        "#studentLoginMessage",
        "هذا حساب المدير. استخدم صفحة دخول الإدارة."
      );

      return;
    }

    $("#studentLoginForm").reset();

    closeModal("studentAuthModal");
    openModal("studentDashboardModal");

    toast("تم تسجيل الدخول بنجاح.");

  } catch (error) {
    console.error(error);

    showMessage(
      "#studentLoginMessage",
      "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور."
    );
  }
}

/* =========================
   تسجيل الخروج
========================= */

async function logoutStudent() {
  try {
    await signOut(auth);

    currentStudent = null;
    studentDocuments = [];

    updateStudentAccountButton(null);

    closeModal("studentDashboardModal");

    toast("تم تسجيل الخروج.");

  } catch (error) {
    console.error(error);
    toast("تعذر تسجيل الخروج.");
  }
}

/* =========================
   مراقبة حساب الطالب
========================= */

async function updateStudentInterface(user) {
  currentStudent = user;

  updateStudentAccountButton(user);

  if (!user) return;

  try {
    await loadStudentProfile(user);
    await loadStudentDocuments();

    if ($("#studentWelcome")) {
      openModal("studentDashboardModal");
    }

  } catch (error) {
    console.error(error);
    toast("تعذر تحميل بيانات حسابك.");
  }
}

/* =========================
   المستندات - مؤجلة مؤقتاً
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
      <p>
        ستتمكن قريباً من حفظ سيرتك الذاتية وشهاداتك
        ورسائل التوصية وغيرها في حسابك.
      </p>
      <p>
        لم يتم تفعيل رفع الملفات حالياً حتى نوفر خدمة تخزين
        مجانية وآمنة.
      </p>
    </div>
  `;

  const form = $("#studentDocumentForm");

  if (form) {
    form.querySelectorAll("input, select, button").forEach(control => {
      control.disabled = true;
    });
  }

  if ($("#studentDocumentMessage")) {
    $("#studentDocumentMessage").textContent =
      "رفع المستندات غير متاح مؤقتاً. سيتم تفعيله لاحقاً.";
  }
}

async function uploadStudentDocument(event) {
  event.preventDefault();

  toast("رفع المستندات غير متاح حالياً.");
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

  renderApplyDocuments();

  if ($("#applyDocumentsMessage")) {
    $("#applyDocumentsMessage").textContent =
      "يمكنك الاطلاع على متطلبات المنحة. اختيار المستندات المحفوظة سيتاح بعد تفعيل مستودع الملفات.";
  }

  openModal("scholarshipApplyModal");
}

function renderApplyDocuments() {
  const container = $("#applySavedDocuments");
  if (!container) return;

  container.innerHTML = `
    <p>
      مستودع المستندات لم يتم تفعيله بعد.
      ستظهر هنا ملفاتك المحفوظة عندما نجهز خدمة التخزين.
    </p>
  `;
}

async function saveScholarshipDocumentSelection() {
  toast("سيتم تفعيل اختيار المستندات بعد تجهيز مستودع الملفات.");
}

/* =========================
   البحث والتصفية
========================= */

$("#searchForm")?.addEventListener("submit", event => {
  event.preventDefault();
  renderScholarships();
});

$("#degreeFilter")?.addEventListener("change", renderScholarships);

$("#searchInput")?.addEventListener("input", renderScholarships);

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

/* =========================
   القائمة الرئيسية
========================= */

$("#menuToggle")?.addEventListener("click", () => {
  $("#mainNav")?.classList.toggle("open");
});

/* =========================
   فتح النوافذ
========================= */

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
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

/* =========================
   تسجيل دخول المدير من الصفحة الرئيسية
========================= */

$("#loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!requireFirebase()) {
    showMessage(
      "#loginMessage",
      "أكمل إعداد Firebase أولاً."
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

      showMessage(
        "#loginMessage",
        "هذا الحساب ليس حساب مدير الموقع."
      );

      return;
    }

    location.href = "admin.html";

  } catch (error) {
    console.error(error);

    showMessage(
      "#loginMessage",
      "تحقق من البريد الإلكتروني وكلمة المرور."
    );
  }
});

/* =========================
   ربط نماذج الطالب
========================= */

document.querySelectorAll("[data-auth-tab]").forEach(button => {
  button.addEventListener("click", () => {
    setAuthTab(button.dataset.authTab);
  });
});

document.querySelectorAll("[data-student-tab]").forEach(button => {
  button.addEventListener("click", () => {
    setStudentTab(button.dataset.studentTab);
  });
});

$("#studentRegisterForm")?.addEventListener(
  "submit",
  registerStudent
);

$("#studentLoginForm")?.addEventListener(
  "submit",
  loginStudent
);

$("#studentProfileForm")?.addEventListener(
  "submit",
  saveStudentProfile
);

$("#studentDocumentForm")?.addEventListener(
  "submit",
  uploadStudentDocument
);

$("#studentLogoutBtn")?.addEventListener(
  "click",
  logoutStudent
);

$("#saveScholarshipDocumentsBtn")?.addEventListener(
  "click",
  saveScholarshipDocumentSelection
);

/* =========================
   زر تجهيز مستندات المنحة
========================= */

$("#scholarshipGrid")?.addEventListener("click", event => {
  const button = event.target.closest(".apply-scholarship-btn");
  if (!button) return;

  openScholarshipApplication(button.dataset.id);
});

/* =========================
   السنة الحالية
========================= */

if ($("#year")) {
  $("#year").textContent = new Date().getFullYear();
}

/* =========================
   حالة تسجيل الدخول
========================= */

updateStudentAccountButton(null);

if (firebaseReady) {
  onAuthStateChanged(auth, user => {
    if (user && user.uid !== ADMIN_UID) {
      updateStudentInterface(user);
    } else {
      currentStudent = null;
      studentDocuments = [];

      updateStudentAccountButton(null);

      closeModal("studentDashboardModal");
    }
  });
}

/* =========================
   تشغيل الموقع
========================= */

loadData();
