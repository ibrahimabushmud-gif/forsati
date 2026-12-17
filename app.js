import { db, auth, firebaseReady } from "./firebase.js";
import {
  collection,
  getDocs,
  addDoc,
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

console.log("Forsati app.js v4 OK");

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
    applyUrl: "https://www.turkiyeburslari.gov.tr/",
    image: ""
  }
];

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

function openModal(id) {
  const el = $("#" + id);
  if (el) el.classList.remove("hidden");
}

function closeModal(id) {
  const el = $("#" + id);
  if (el) el.classList.add("hidden");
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

// إغلاق النوافذ بزر X أو بالضغط على الخلفية السوداء أو بزر Esc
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
  if (event.key === "Escape") closeAllModals();
});

function updateStudentAccountButton(user) {
  const btn = $("#studentAccountOpen");
  if (!btn) return;
  if (user) {
    btn.innerHTML = `<span class="student-account-icon" aria-hidden="true">👤</span><span>حسابي</span>`;
    btn.setAttribute("aria-label", "فتح لوحة الطالب");
  } else {
    btn.innerHTML = `<span class="student-account-icon" aria-hidden="true">👤</span><span>حساب الطالب</span>`;
    btn.setAttribute("aria-label", "تسجيل حساب الطالب");
  }
}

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
    const [scholarshipSnap, bannerSnap] = await Promise.all([
      getDocs(query(collection(db, "scholarships"), orderBy("createdAt", "desc"), limit(60))),
      getDocs(query(collection(db, "banners"), orderBy("order", "asc")))
    ]);
    scholarships = scholarshipSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    banners = bannerSnap.docs.map(d => ({ id: d.id, ...d.data() }));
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
      <div class="scholarship-image" style="${s.image ? `background-image:url('${esc(s.image)}')` : ""}">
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
  const el = $("#bannerSlider");
  if (!el) return;
  const activeBanners = banners.filter(b => b.active !== false);

  if (!activeBanners.length) {
    el.innerHTML = `
      <div class="banner-placeholder">
        <span>مساحة البنرات الإعلانية</span>
        <small>يمكن لمدير الموقع إضافة البنرات من لوحة الإدارة</small>
      </div>
    `;
    if ($("#bannerDots")) $("#bannerDots").innerHTML = "";
    return;
  }

  el.innerHTML = activeBanners.map(b => `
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

function setAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.authTab === tab);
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
    const cred = await createUserWithEmailAndPassword
