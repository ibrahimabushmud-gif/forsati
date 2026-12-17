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

console.log("Forsati app.js v4 loaded");

const $ = s => document.querySelector(s);
const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

let scholarships = [];
let banners = [];
let selectedCategory = "";
let currentStudent = null;
let currentStudentProfile = {};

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

function closeAllModals() {
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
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
   إغلاق النوافذ بالضغط على الشاشة السوداء أو Esc
========================= */

document.addEventListener("click", event => {
  const closeBtn = event.target.closest("[data-close]");
  if (closeBtn) {
    closeModal(closeBtn.dataset.close);
    return;
  }

  if (event.target.classList.contains("modal")) {
    event.target.classList.add("hidden");
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeAllModals();
  }
});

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
    accountButton.setAttribute("aria-label", "فتح لوحة الطالب");
  } else {
    accountButton.innerHTML = `
      <span class="student-account-icon" aria-hidden="true">👤</span>
      <span>حساب الطالب</span>
    `;
    accountButton.setAttribute("aria-label", "تسجيل حساب الطالب");
  }
}

/* =========================
   تحميل المنح والبنرات
========================= */

function populateCountryFilter() {
  const select = $("#countryFilter");
  if (!select) return;

  const countries = [...new Set(
    scholarships.map(s => String(s.country || "").trim()).filter(Boolean)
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
    if ($("#heroScholarshipCount")) $("#heroScholarshipCount").textContent = scholarships.length;
    return;
  }

  try {
    const [scholarshipSnapshot, bannerSnapshot] = await Promise.all([
      getDocs(query(collection(db, "scholarships"), orderBy("createdAt", "desc"), limit(60))),
      getDocs(query(collection(db, "banners"), orderBy("order", "asc")))
    ]);

    scholarships = scholarshipSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    banners = bannerSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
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
    const categoryMatch = !selectedCategory || s.funding === selectedCategory || degrees.includes(selectedCategory);
    const degreeMatch = !degree || degrees.includes(degree);
    const countryMatch = !country || String(s.country || "").trim() === country;
    const fundingMatch = !funding || String(s.funding || "").trim() === funding;

    const searchMatch = !term || [
      s.title, s.country, s.university, degrees.join(" "), s.description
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

        <a class="card-link" href="${esc(s.applyUrl || "#")}" target="_blank" rel="noopener">
          تفاصيل وطريقة التقديم ←
        </a>

        <button type="button" class="details-button apply-scholarship-btn" data-id="${esc(s.id)}">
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
   حساب الطالب والدخول
========================= */

function setAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.authTab === tab);
  });

  $("#studentLoginForm")?.classList.toggle("hidden", tab !== "login");
  $("#studentRegisterForm")?.classList.toggle("hidden", tab !== "register");
}

async function loadStudentProfile(user) {
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    currentStudentProfile = snap.exists() ? snap.data() : {};
  } catch (err) {
    console.error(err);
  }
}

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
    toast("تم إنشاء حسابك بنجاح، جارٍ نقلك للوحة الطالب...");
    location.href = "dashboard.html";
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
    toast("تم تسجيل الدخول، جارٍ فتح لوحة الطالب...");
    location.href = "dashboard.html";
  } catch (error) {
    console.error(error);
    showMessage("#studentLoginMessage", "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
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
  } catch (error) {
    console.error(error);
    showMessage("#consultationMessage", "تعذر إرسال الطلب. تأكد من قواعد Firestore.");
  }
}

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
    .filter(
