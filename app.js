
import { db, auth, firebaseReady } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);

let scholarships = [];
let banners = [];
let selectedCategory = "";

const demoScholarships = [
  {
    id: "demo1",
    title: "منحة الحكومة التركية",
    country: "تركيا",
    university: "جامعات تركية",
    degree: ["بكالوريوس", "ماجستير", "دكتوراه"],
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
    degree: ["ماجستير"],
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
    degree: ["دكتوراه"],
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

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3000);
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function getDegrees(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value) return [value];
  return [];
}

async function loadData() {
  if (!firebaseReady) {
    scholarships = demoScholarships;
    banners = [];
    renderScholarships();
    renderBanners();
    $("#heroScholarshipCount").textContent = scholarships.length;
    return;
  }

  try {
    const [s, b] = await Promise.all([
      getDocs(query(
        collection(db, "scholarships"),
        orderBy("createdAt", "desc"),
        limit(60)
      )),
      getDocs(query(collection(db, "banners"), orderBy("order", "asc")))
    ]);

    scholarships = s.docs.map(d => ({ id: d.id, ...d.data() }));
    banners = b.docs.map(d => ({ id: d.id, ...d.data() }));

  } catch (e) {
    console.error(e);
    scholarships = demoScholarships;
    banners = [];
    toast("تعذر تحميل البيانات. تحقق من إعدادات Firebase.");
  }

  renderScholarships();
  renderBanners();

  $("#heroScholarshipCount").textContent = scholarships.length;
}

function statusClass(status) {
  if (status === "مغلقة") return "status-closed";
  if (status === "قريباً") return "status-soon";
  return "status-open";
}

function renderScholarships() {
  const term = ($("#searchInput")?.value || "").trim().toLowerCase();
  const degree = $("#degreeFilter")?.value || "";

  const list = scholarships.filter(s => {
    const degrees = getDegrees(s.degree);

    const categoryMatch =
      !selectedCategory ||
      s.funding === selectedCategory ||
      degrees.includes(selectedCategory);

    const degreeMatch = !degree || degrees.includes(degree);

    const searchText = [
      s.title,
      s.country,
      s.university,
      degrees.join(" "),
      s.description
    ].join(" ").toLowerCase();

    return categoryMatch && degreeMatch && (!term || searchText.includes(term));
  });

  $("#scholarshipGrid").innerHTML = list.map(s => {
    const degrees = getDegrees(s.degree);

    return `
      <article class="scholarship-card">

        <div class="scholarship-image"
          style="${s.image ? `background-image:url('${esc(s.image)}')` : ""}">

          <span>${esc(s.funding || "فرصة تعليمية")}</span>

          <b>🎓</b>
        </div>

        <div class="scholarship-content">

          <div class="card-meta">
            <span>🌍 ${esc(s.country || "دولي")}</span>
            <span>${esc(degrees.join("، "))}</span>
          </div>

          <div class="scholarship-status ${statusClass(s.status)}">
            ${esc(s.status || "مفتوحة")}
          </div>

          <h3>${esc(s.title)}</h3>

          <p>${esc(s.university || "جهة مانحة")}</p>

          <div class="card-deadline">
            <span>آخر موعد للتقديم</span>
            <strong>${esc(s.deadline || "راجع الموقع الرسمي")}</strong>
          </div>

          <button class="card-link details-button" data-details="${esc(s.id)}">
            عرض تفاصيل المنحة
            <span>←</span>
          </button>

        </div>
      </article>
    `;
  }).join("");

  $("#emptyState").classList.toggle("hidden", list.length !== 0);
}

function openScholarshipDetails(id) {
  const s = scholarships.find(x => x.id === id);
  if (!s) return;

  const degrees = getDegrees(s.degree);

  let modal = $("#scholarshipDetailsModal");

  if (!modal) {
    modal = document.createElement("div");
    modal.id = "scholarshipDetailsModal";
    modal.className = "modal hidden";
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="modal-card scholarship-details-card">

      <button class="modal-close" data-detail-close>×</button>

      ${s.image ? `
        <img class="details-image" src="${esc(s.image)}" alt="${esc(s.title)}">
      ` : ""}

      <div class="details-heading">
        <span class="scholarship-status ${statusClass(s.status)}">
          ${esc(s.status || "مفتوحة")}
        </span>

        <h2>${esc(s.title)}</h2>
        <p>${esc(s.university || "جهة مانحة")}</p>
      </div>

      <div class="details-info-grid">
        <div>
          <small>الدولة</small>
          <strong>${esc(s.country || "غير محدد")}</strong>
        </div>

        <div>
          <small>الدرجات العلمية</small>
          <strong>${esc(degrees.join("، ") || "غير محدد")}</strong>
        </div>

        <div>
          <small>نوع التمويل</small>
          <strong>${esc(s.funding || "غير محدد")}</strong>
        </div>

        <div>
          <small>آخر موعد</small>
          <strong>${esc(s.deadline || "غير محدد")}</strong>
        </div>

        <div>
          <small>لغة الدراسة</small>
          <strong>${esc(s.language || "راجع الجهة المانحة")}</strong>
        </div>
      </div>

      <div class="details-section">
        <h3>نبذة عن المنحة</h3>
        <p>${esc(s.description || "لم تتم إضافة وصف لهذه المنحة بعد.")}</p>
      </div>

      <div class="details-section">
        <h3>الشروط والأوراق المطلوبة</h3>
        <p>${esc(s.requirements || "يرجى مراجعة الموقع الرسمي للجهة المانحة.")}</p>
      </div>

      <a class="btn btn-primary full details-apply"
         href="${esc(s.applyUrl || "#")}"
         target="_blank"
         rel="noopener noreferrer">
        الانتقال إلى الموقع الرسمي للتقديم ↗
      </a>

    </div>
  `;

  modal.classList.remove("hidden");

  modal.querySelector("[data-detail-close]").onclick = () => {
    modal.classList.add("hidden");
  };

  modal.onclick = e => {
    if (e.target === modal) modal.classList.add("hidden");
  };
}

$("#scholarshipGrid").addEventListener("click", e => {
  const button = e.target.closest("[data-details]");
  if (!button) return;

  openScholarshipDetails(button.dataset.details);
});

function renderBanners() {
  const el = $("#bannerSlider");

  const activeBanners = banners.filter(b => b.active !== false);

  if (!activeBanners.length) {
    el.innerHTML = `
      <div class="banner-placeholder">
        <span>مساحة البنرات الإعلانية</span>
        <small>يمكن لمدير الموقع إضافة البنرات من لوحة الإدارة</small>
      </div>
    `;

    $("#bannerDots").innerHTML = "";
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

  $("#bannerDots").innerHTML = activeBanners.map((_, i) => `
    <i class="${i === 0 ? "active" : ""}"></i>
  `).join("");
}

$("#searchForm").addEventListener("submit", e => {
  e.preventDefault();
  renderScholarships();
});

$("#categoryChips").addEventListener("click", e => {
  const button = e.target.closest("button[data-category]");
  if (!button) return;

  selectedCategory = button.dataset.category;

  document.querySelectorAll(".chip").forEach(x => {
    x.classList.toggle("active", x === button);
  });

  renderScholarships();
});

document.querySelectorAll(".category-card").forEach(a => {
  a.addEventListener("click", () => {
    selectedCategory = a.dataset.degree;
    $("#degreeFilter").value = selectedCategory;
    renderScholarships();
  });
});

$("#menuToggle").addEventListener("click", () => {
  $("#mainNav").classList.toggle("open");
});

$("#loginOpen").addEventListener("click", () => {
  $("#loginModal").classList.remove("hidden");
});

document.querySelectorAll("[data-close]").forEach(b => {
  b.addEventListener("click", () => {
    $("#" + b.dataset.close).classList.add("hidden");
  });
});

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!firebaseReady) {
    $("#loginMessage").textContent =
      "أكمل إعداد Firebase أولاً، ثم سجّل الدخول من صفحة admin.html.";
    return;
  }

  try {
    await signInWithEmailAndPassword(
      auth,
      $("#adminEmail").value,
      $("#adminPassword").value
    );

    location.href = "admin.html";

  } catch (err) {
    $("#loginMessage").textContent =
      "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.";
  }
});

$("#year").textContent = new Date().getFullYear();

loadData();
