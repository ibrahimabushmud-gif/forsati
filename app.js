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
  sendEmailVerification,
  sendPasswordResetEmail,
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
let currentUser = null;
let currentProfile = {};
let authCheckTimer = null;
let isSigningOut = false;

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
    applyUrl: "https://erasmus-plus.ec.europa.eu/",
    image: ""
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
    applyUrl: "https://www.scholarshipportal.com/",
    image: ""
  }
];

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

function showMessage(selector, message, success = false) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.style.color = success ? "#2ecc71" : "#ff8a80";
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

function closeStudentDropdown() {
  $("#studentAccountDropdown")?.classList.add("hidden");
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

function isValidEmailFormat(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

document.addEventListener("click", event => {
  const closeBtn = event.target.closest("[data-close]");
  if (closeBtn) {
    closeModal(closeBtn.dataset.close);
    return;
  }
  if (event.target.classList.contains("modal")) {
    event.target.classList.add("hidden");
  }
  if (!event.target.closest(".student-menu-wrap")) {
    closeStudentDropdown();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeAllModals();
    closeStudentDropdown();
  }
});

function syncConsultationUserFields(user) {
  const nameVal = currentProfile.name || user?.displayName || "";
  const phoneVal = currentProfile.whatsapp || "";
  if ($("#consultationStudentName") && !$("#consultationStudentName").value && nameVal) {
    $("#consultationStudentName").value = nameVal;
  }
  if ($("#consultationStudentPhone") && !$("#consultationStudentPhone").value && phoneVal) {
    $("#consultationStudentPhone").value = phoneVal;
  }
  if ($("#quickConsultName") && !$("#quickConsultName").value && nameVal) {
    $("#quickConsultName").value = nameVal;
  }
  if ($("#quickConsultPhone") && !$("#quickConsultPhone").value && phoneVal) {
    $("#quickConsultPhone").value = phoneVal;
  }
}

function updateAccountButtons(user) {
  const studentBtn = $("#studentAccountOpen");
  const adminBtn = $("#loginOpen");

  if (studentBtn) {
    if (user && user.uid !== ADMIN_UID) {
      const firstName = (currentProfile.name || user.displayName || "حسابي").split(" ")[0];
      studentBtn.innerHTML = `<span class="student-account-icon" aria-hidden="true">👤</span><span>${esc(firstName)} ▾</span>`;
      studentBtn.setAttribute("aria-label", "خيارات حساب الطالب");
    } else {
      studentBtn.innerHTML = `<span class="student-account-icon" aria-hidden="true">👤</span><span>حساب الطالب</span>`;
      studentBtn.setAttribute("aria-label", "تسجيل حساب الطالب");
      closeStudentDropdown();
    }
  }

  if (adminBtn) {
    if (user && user.uid === ADMIN_UID) {
      adminBtn.textContent = "لوحة الإدارة";
    } else {
      adminBtn.textContent = "دخول الإدارة";
    }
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
  showMessage("#studentLoginMessage", "");
  showMessage("#studentRegisterMessage", "");
}

async function loadUserProfile(user) {
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    currentProfile = snap.exists() ? snap.data() : {};
    updateAccountButtons(user);
    syncConsultationUserFields(user);
  } catch (err) {
    console.error(err);
  }
}

function handleVerifyEmailPreview() {
  const email = ($("#studentRegisterEmail")?.value || "").trim().toLowerCase();
  if (!email || !isValidEmailFormat(email) || email.endsWith("@gmial.com") || email.endsWith("@gamil.com")) {
    showMessage("#studentRegisterMessage", "اكتب بريداً إلكترونياً صحيحاً أولاً ليتم تجهيز رابط التحقق.");
    return;
  }
  $("#emailVerificationBox")?.classList.remove("hidden");
  showMessage("#studentRegisterMessage", "تم فحص البريد؛ عند الضغط على (إنشاء حسابي الآن) سنرسل رابط التحقق إلى بريدك.", true);
}

async function registerStudent(event) {
  event.preventDefault();
  if (!requireFirebase()) return;

  const name = $("#studentRegisterName").value.trim();
  const email = $("#studentRegisterEmail").value.trim().toLowerCase();
  const countryCode = $("#studentWhatsappCode").value;
  const whatsappNumber = $("#studentWhatsappNumber").value.trim();
  const password = $("#studentRegisterPassword").value;
  const confirmPassword = $("#studentRegisterConfirm").value;
  const confirmed = $("#confirmDataCheckbox")?.checked;

  if (!name || !email || !whatsappNumber || !password) {
    showMessage("#studentRegisterMessage", "يرجى تعبئة جميع الحقول.");
    return;
  }

  if (!isValidEmailFormat(email) || email.endsWith("@gmial.com") || email.endsWith("@gamil.com")) {
    showMessage("#studentRegisterMessage", "تحقق من كتابة البريد الإلكتروني بشكل صحيح (مثل example@gmail.com).");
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

  if (!confirmed) {
    showMessage("#studentRegisterMessage", "يرجى تأكيد أن بياناتك وبريدك الإلكتروني صحيحة قبل إنشاء الحساب.");
    return;
  }

  const whatsapp = countryCode + whatsappNumber.replace(/\D/g, "");

  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });

    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      name,
      email,
      whatsapp,
      country: "",
      education: "",
      major: "",
      adminNotes: "",
      createdAt: serverTimestamp()
    }, { merge: true });

    try {
      await sendEmailVerification(cred.user);
    } catch (verifyErr) {
      console.warn("Verification email notice:", verifyErr);
    }

    $("#studentRegisterForm").reset();
    $("#emailVerificationBox")?.classList.add("hidden");
    closeModal("studentAuthModal");
    toast("تم إنشاء حسابك وإرسال رابط تحقق إلى بريدك الإلكتروني...");
    window.location.href = "dashboard.html";
  } catch (error) {
    console.error(error);
    let msg = "تعذر إنشاء الحساب.";
    if (error.code === "auth/email-already-in-use") msg = "هذا البريد مسجل مسبقاً. سجل الدخول بدلاً من إنشاء حساب جديد.";
    else if (error.code === "auth/invalid-email") msg = "البريد الإلكتروني غير صحيح.";
    else if (error.code === "auth/weak-password") msg = "كلمة المرور ضعيفة.";
    showMessage("#studentRegisterMessage", msg);
  }
}

async function handleForgotPassword() {
  if (!requireFirebase()) return;
  const email = ($("#studentLoginEmail")?.value || "").trim().toLowerCase();
  if (!email || !isValidEmailFormat(email)) {
    showMessage("#studentLoginMessage", "اكتب بريدك الإلكتروني في خانة البريد أولاً لإرسال رابط استعادة كلمة المرور.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showMessage("#studentLoginMessage", "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني (تحقق من الوارد والرسائل غير المرغوب فيها).", true);
    toast("تم إرسال رابط استعادة كلمة المرور إلى بريدك.");
  } catch (error) {
    console.error(error);
    showMessage("#studentLoginMessage", "تعذر إرسال رابط الاستعادة. تأكد من صحة البريد الإلكتروني.");
  }
}

async function loginStudent(event) {
  event.preventDefault();
  if (!requireFirebase()) return;

  const email = $("#studentLoginEmail").value.trim();
  const password = $("#studentLoginPassword").value;

  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await signInWithEmailAndPassword(auth, email, password);

    if (cred.user.uid === ADMIN_UID) {
      $("#studentLoginForm").reset();
      closeModal("studentAuthModal");
      window.location.href = "admin.html";
      return;
    }

    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      name: cred.user.displayName || email.split("@")[0],
      email: cred.user.email || email
    }, { merge: true });

    $("#studentLoginForm").reset();
    closeModal("studentAuthModal");
    toast("تم تسجيل الدخول بنجاح...");
    window.location.href = "dashboard.html";
  } catch (error) {
    console.error(error);
    showMessage("#studentLoginMessage", "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
  }
}

async function sendConsultationData(payload, msgSelector, resetFormEl, modalToClose = "") {
  if (!requireFirebase()) return;

  const activeUser = currentUser || auth.currentUser;
  const studentName = payload.studentName || currentProfile.name || activeUser?.displayName || "";
  const studentPhone = payload.studentPhone || currentProfile.whatsapp || "";

  if (!studentName || !studentPhone || !payload.type || !payload.education || !payload.major || !payload.details) {
    showMessage(msgSelector, "يرجى تعبئة جميع الحقول المطلوبة.");
    return;
  }

  try {
    await addDoc(collection(db, "consultations"), {
      uid: activeUser ? activeUser.uid : "guest",
      studentName,
      studentEmail: activeUser?.email || "",
      studentWhatsapp: studentPhone,
      type: payload.type,
      education: payload.education,
      major: payload.major,
      preferredTime: payload.preferredTime || "",
      details: payload.details,
      status: "قيد المراجعة",
      createdAt: serverTimestamp()
    });

    resetFormEl?.reset();
    syncConsultationUserFields(activeUser);
    showMessage(msgSelector, "تم إرسال طلب الاستشارة بنجاح وسنتواصل معك قريباً.", true);
    toast("تم إرسال طلب الاستشارة بنجاح.");
    if (modalToClose) {
      setTimeout(() => closeModal(modalToClose), 900);
    }
  } catch (error) {
    console.error(error);
    showMessage(msgSelector, "تعذر إرسال الطلب. تحقق من الاتصال أو قواعد Firestore.");
  }
}

async function submitConsultation(event) {
  event.preventDefault();
  await sendConsultationData(
    {
      studentName: ($("#consultationStudentName")?.value || "").trim(),
      studentPhone: ($("#consultationStudentPhone")?.value || "").trim(),
      type: ($("#consultationType")?.value || "").trim(),
      education: ($("#consultationEducation")?.value || "").trim(),
      major: ($("#consultationMajor")?.value || "").trim(),
      preferredTime: ($("#consultationPreferredTime")?.value || "").trim(),
      details: ($("#consultationDetails")?.value || "").trim()
    },
    "#consultationMessage",
    $("#consultationForm")
  );
}

async function submitQuickConsultation(event) {
  event.preventDefault();
  await sendConsultationData(
    {
      studentName: ($("#quickConsultName")?.value || "").trim(),
      studentPhone: ($("#quickConsultPhone")?.value || "").trim(),
      type: ($("#quickConsultType")?.value || "").trim(),
      education: ($("#quickConsultEducation")?.value || "").trim(),
      major: ($("#quickConsultMajor")?.value || "").trim(),
      preferredTime: ($("#quickConsultTime")?.value || "").trim(),
      details: ($("#quickConsultDetails")?.value || "").trim()
    },
    "#quickConsultMessage",
    $("#quickConsultationForm"),
    "consultationModal"
  );
}

function openScholarshipApplication(scholarshipId) {
  const scholarship = scholarships.find(s => s.id === scholarshipId);
  if (!scholarship) return;

  const activeUser = currentUser || auth.currentUser;
  if (!activeUser) {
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

  openModal("scholarshipApplyModal");
}

$("#searchForm")?.addEventListener("submit", e => { e.preventDefault(); renderScholarships(); });
$("#degreeFilter")?.addEventListener("change", renderScholarships);
$("#countryFilter")?.addEventListener("change", renderScholarships);
$("#fundingFilter")?.addEventListener("change", renderScholarships);
$("#searchInput")?.addEventListener("input", renderScholarships);
$("#resetSearch")?.addEventListener("click", resetAllFilters);
$("#emptyResetSearch")?.addEventListener("click", resetAllFilters);

$("#categoryChips")?.addEventListener("click", event => {
  const btn = event.target.closest("button[data-category]");
  if (!btn) return;
  selectedCategory = btn.dataset.category;
  document.querySelectorAll(".chip").forEach(chip => chip.classList.toggle("active", chip === btn));
  renderScholarships();
});

document.querySelectorAll(".category-card").forEach(card => {
  card.addEventListener("click", () => {
    selectedCategory = card.dataset.degree;
    if ($("#degreeFilter")) $("#degreeFilter").value = selectedCategory;
    renderScholarships();
  });
});

$("#menuToggle")?.addEventListener("click", () => $("#mainNav")?.classList.toggle("open"));

$("#loginOpen")?.addEventListener("click", () => {
  const activeUser = currentUser || auth.currentUser;
  if (activeUser && activeUser.uid === ADMIN_UID) {
    window.location.href = "admin.html";
    return;
  }
  openModal("loginModal");
});

$("#studentAccountOpen")?.addEventListener("click", event => {
  event.stopPropagation();
  const activeUser = currentUser || auth.currentUser;
  if (activeUser && activeUser.uid !== ADMIN_UID) {
    $("#studentAccountDropdown")?.classList.toggle("hidden");
  } else {
    setAuthTab("login");
    openModal("studentAuthModal");
  }
});

$("#homeStudentLogoutBtn")?.addEventListener("click", async () => {
  if (isSigningOut) return;
  isSigningOut = true;
  closeStudentDropdown();
  try {
    if (firebaseReady) await signOut(auth);
  } catch (err) {
    console.error(err);
  } finally {
    currentUser = null;
    currentProfile = {};
    updateAccountButtons(null);
    isSigningOut = false;
    toast("تم تسجيل الخروج بنجاح.");
  }
});

$("#consultationOpen")?.addEventListener("click", () => {
  showMessage("#quickConsultMessage", "");
  syncConsultationUserFields(currentUser || auth.currentUser);
  openModal("consultationModal");
});

$("#loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!requireFirebase()) return;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await signInWithEmailAndPassword(
      auth,
      $("#adminEmail").value,
      $("#adminPassword").value
    );
    if (cred.user.uid !== ADMIN_UID) {
      showMessage("#loginMessage", "هذا الحساب ليس حساب مدير الموقع.");
      return;
    }
    window.location.href = "admin.html";
  } catch (error) {
    console.error(error);
    showMessage("#loginMessage", "تحقق من البريد الإلكتروني وكلمة المرور.");
  }
});

document.querySelectorAll("[data-auth-tab]").forEach(button => {
  button.addEventListener("click", () => setAuthTab(button.dataset.authTab));
});

$("#verifyEmailActionBtn")?.addEventListener("click", handleVerifyEmailPreview);
$("#forgotPasswordBtn")?.addEventListener("click", handleForgotPassword);
$("#studentRegisterForm")?.addEventListener("submit", registerStudent);
$("#studentLoginForm")?.addEventListener("submit", loginStudent);
$("#consultationForm")?.addEventListener("submit", submitConsultation);
$("#quickConsultationForm")?.addEventListener("submit", submitQuickConsultation);
$("#saveScholarshipDocumentsBtn")?.addEventListener("click", () => toast("تم حفظ الملاحظة."));

$("#scholarshipGrid")?.addEventListener("click", event => {
  const button = event.target.closest(".apply-scholarship-btn");
  if (!button) return;
  openScholarshipApplication(button.dataset.id);
});

if ($("#year")) $("#year").textContent = new Date().getFullYear();

updateAccountButtons(null);

if (firebaseReady) {
  onAuthStateChanged(auth, async user => {
    if (isSigningOut) return;
    clearTimeout(authCheckTimer);
    if (user) {
      currentUser = user;
      updateAccountButtons(currentUser);
      await loadUserProfile(currentUser);
    } else {
      authCheckTimer = setTimeout(() => {
        if (!auth.currentUser && !isSigningOut) {
          currentUser = null;
          currentProfile = {};
          updateAccountButtons(null);
        }
      }, 750);
    }
  });
}

loadData();
