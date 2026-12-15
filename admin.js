
import { db, auth, storage, firebaseReady } from "./firebase.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

/* =========================================
   إعدادات المدير والحماية
========================================= */

const ADMIN_UID = "xYvjwdoysTUXRtncsPJb9XBQrnX2";

const $ = s => document.querySelector(s);

let scholarships = [];
let banners = [];
let articles = [];
let editing = null;
let kind = "scholarships";
let currentAdmin = false;

const degrees = [
  "بكالوريوس",
  "ماجستير",
  "دكتوراه",
  "دبلوم",
  "تدريب"
];

const titles = {
  overview: "نظرة عامة",
  scholarships: "إدارة المنح",
  banners: "البنرات الإعلانية",
  articles: "المقالات",
  settings: "إعدادات الموقع"
};

/* =========================================
   أدوات مساعدة
========================================= */

function toast(message) {
  const t = $("#toast");
  if (!t) return;

  t.textContent = message;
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

function isAdminUser(user) {
  return !!user && user.uid === ADMIN_UID;
}

function requireAdmin() {
  if (!firebaseReady) {
    toast("أكمل إعداد Firebase أولاً.");
    return false;
  }

  if (!currentAdmin || !isAdminUser(auth.currentUser)) {
    toast("ليس لديك صلاحية الدخول إلى لوحة الإدارة.");
    return false;
  }

  return true;
}

function getDegrees(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value) return [value];
  return [];
}

/* =========================================
   التنقل بين أقسام الإدارة
========================================= */

function showTab(tab) {
  if (!requireAdmin()) return;

  document.querySelectorAll(".admin-tab").forEach(x => {
    x.classList.toggle("active", x.id === "tab-" + tab);
  });

  document.querySelectorAll(".admin-nav button").forEach(x => {
    x.classList.toggle("active", x.dataset.tab === tab);
  });

  if ($("#adminPageTitle")) {
    $("#adminPageTitle").textContent = titles[tab] || "لوحة الإدارة";
  }
}

document.querySelectorAll(".admin-nav button").forEach(button => {
  button.addEventListener("click", () => {
    showTab(button.dataset.tab);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showTab(button.dataset.go);
  });
});

/* =========================================
   تحميل البيانات
========================================= */

async function loadAll() {
  if (!requireAdmin()) return;

  const [s, b, a] = await Promise.all([
    getDocs(query(
      collection(db, "scholarships"),
      orderBy("createdAt", "desc")
    )),
    getDocs(query(
      collection(db, "banners"),
      orderBy("order", "asc")
    )),
    getDocs(query(
      collection(db, "articles"),
      orderBy("createdAt", "desc")
    ))
  ]);

  scholarships = s.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  banners = b.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  articles = a.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  renderAll();
}

/* =========================================
   عرض البيانات
========================================= */

function renderAll() {
  if (!requireAdmin()) return;

  $("#statScholarships").textContent = scholarships.length;
  $("#statBanners").textContent =
    banners.filter(x => x.active !== false).length;
  $("#statArticles").textContent = articles.length;

  $("#scholarshipTable").innerHTML = scholarships.map(s => {
    const degreeText = getDegrees(s.degree).join("، ") || "—";

    return `
      <tr>
        <td>${esc(s.title)}</td>
        <td>${esc(s.country)}</td>
        <td>${esc(degreeText)}</td>
        <td>${esc(s.deadline || "—")}</td>
        <td>
          <span class="status ${
            s.status === "مغلقة"
              ? "status-closed"
              : s.status === "قريباً"
                ? "status-soon"
                : "status-open"
          }">
            ${esc(s.status || "مفتوحة")}
          </span>
        </td>
        <td>
          <button class="table-action"
            data-edit="scholarships"
            data-id="${esc(s.id)}">تعديل</button>

          <button class="table-action danger"
            data-delete="scholarships"
            data-id="${esc(s.id)}">حذف</button>
        </td>
      </tr>
    `;
  }).join("") || '<tr><td colspan="6">لا توجد منح بعد.</td></tr>';

  $("#bannerAdminList").innerHTML = banners.map(b => `
    <div class="banner-admin-card">
      <img src="${esc(b.image || "")}" alt="">

      <div class="banner-admin-info">
        <strong>${esc(b.title || "بنر بدون عنوان")}</strong>
        <small>
          الترتيب: ${Number(b.order || 0)}
          · ${b.active === false ? "مخفي" : "ظاهر"}
        </small>
      </div>

      <button class="table-action"
        data-edit="banners"
        data-id="${esc(b.id)}">تعديل</button>

      <button class="table-action danger"
        data-delete="banners"
        data-id="${esc(b.id)}">حذف</button>
    </div>
  `).join("") || '<p class="muted">لم تتم إضافة بنرات بعد.</p>';

  $("#articleTable").innerHTML = articles.map(a => `
    <tr>
      <td>${esc(a.title)}</td>
      <td>
        ${
          a.createdAt?.toDate
            ? esc(a.createdAt.toDate().toLocaleDateString("ar"))
            : "—"
        }
      </td>
      <td>
        <button class="table-action"
          data-edit="articles"
          data-id="${esc(a.id)}">تعديل</button>

        <button class="table-action danger"
          data-delete="articles"
          data-id="${esc(a.id)}">حذف</button>
      </td>
    </tr>
  `).join("") || '<tr><td colspan="3">لا توجد مقالات بعد.</td></tr>';
}

/* =========================================
   حقول المحرر
========================================= */

function field(label, name, value = "", type = "text", required = false) {
  return `
    <label>
      ${label}
      <input
        name="${name}"
        type="${type}"
        value="${esc(value || "")}"
        ${required ? "required" : ""}
      >
    </label>
  `;
}

function area(label, name, value = "") {
  return `
    <label>
      ${label}
      <textarea name="${name}" rows="4">${esc(value || "")}</textarea>
    </label>
  `;
}

function degreeOptions(selected = []) {
  return `
    <div class="degree-options">
      <strong>الدرجات العلمية المتاحة للمنحة</strong>
      <small>يمكنك اختيار أكثر من درجة علمية.</small>

      <div class="degree-checkboxes">
        ${degrees.map(degree => `
          <label class="degree-option">
            <input
              type="checkbox"
              name="degree"
              value="${degree}"
              ${selected.includes(degree) ? "checked" : ""}
            >
            <span>${degree}</span>
          </label>
        `).join("")}
      </div>
    </div>
  `;
}

/* =========================================
   محرر الصور
========================================= */

function imageFields(item, type) {
  const currentImage = item?.image || "";

  return `
    <div class="image-editor">
      <strong>
        صورة ${type === "scholarships" ? "المنحة" : "البنر"}
      </strong>

      <label>
        طريقة إضافة الصورة
        <select name="imageMode" class="image-mode">
          <option value="url">إضافة رابط صورة</option>
          <option value="upload">رفع صورة من الجهاز</option>
        </select>
      </label>

      <div class="image-url-field">
        <label>
          رابط الصورة
          <input
            name="image"
            type="url"
            placeholder="https://example.com/image.jpg"
            value="${esc(currentImage)}"
          >
        </label>
      </div>

      <div class="image-upload-field hidden">
        <label>
          اختر صورة من جهازك
          <input
            name="imageFile"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
          >
        </label>
        <small>الحد الأقصى لحجم الصورة 5 ميجابايت.</small>
      </div>

      <div class="image-preview-wrap ${currentImage ? "" : "hidden"}">
        <span>معاينة الصورة</span>
        <img
          class="image-preview"
          src="${esc(currentImage)}"
          alt="معاينة الصورة"
        >
      </div>
    </div>
  `;
}

function setupImageEditor(form) {
  const mode = form.querySelector(".image-mode");
  const urlField = form.querySelector(".image-url-field");
  const uploadField = form.querySelector(".image-upload-field");
  const fileInput = form.querySelector('[name="imageFile"]');
  const urlInput = form.querySelector('[name="image"]');
  const previewWrap = form.querySelector(".image-preview-wrap");
  const preview = form.querySelector(".image-preview");

  function updateMode() {
    const upload = mode.value === "upload";
    urlField.classList.toggle("hidden", upload);
    uploadField.classList.toggle("hidden", !upload);
  }

  function showPreview(src) {
    if (!src) {
      previewWrap.classList.add("hidden");
      preview.removeAttribute("src");
      return;
    }

    preview.src = src;
    previewWrap.classList.remove("hidden");
  }

  mode.addEventListener("change", updateMode);

  urlInput.addEventListener("input", () => {
    if (mode.value === "url") {
      showPreview(urlInput.value.trim());
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast("الملف المحدد ليس صورة.");
      fileInput.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast("حجم الصورة أكبر من 5 ميجابايت.");
      fileInput.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => showPreview(reader.result);
    reader.readAsDataURL(file);
  });

  if (urlInput.value) showPreview(urlInput.value);
  updateMode();
}

/* =========================================
   فتح محرر الإضافة والتعديل
========================================= */

function openEditor(type, item = null) {
  if (!requireAdmin()) return;

  kind = type;
  editing = item;

  const isS = type === "scholarships";
  const isB = type === "banners";
  const isA = type === "articles";

  $("#editorTitle").textContent =
    (item ? "تعديل " : "إضافة ") +
    (isS ? "منحة" : isB ? "بنر" : "مقال");

  let html = "";

  if (isS) {
    html =
      field("اسم المنحة", "title", item?.title, "text", true) +
      field("الدولة", "country", item?.country, "text", true) +
      field("الجامعة / الجهة", "university", item?.university) +
      degreeOptions(getDegrees(item?.degree)) +

      `<label>
        نوع التمويل
        <select name="funding">
          <option value="ممولة بالكامل">ممولة بالكامل</option>
          <option value="تمويل جزئي">تمويل جزئي</option>
          <option value="غير محدد">غير محدد</option>
        </select>
      </label>` +

      field("آخر موعد للتقديم", "deadline", item?.deadline, "date") +
      imageFields(item, type) +
      field("رابط التقديم الرسمي", "applyUrl", item?.applyUrl, "url", true) +
      area("وصف المنحة", "description", item?.description) +
      area("الشروط والأوراق المطلوبة", "requirements", item?.requirements) +
      field("متطلبات اللغة", "language", item?.language) +

      `<label>
        حالة المنحة
        <select name="status">
          <option value="مفتوحة">مفتوحة</option>
          <option value="قريباً">قريباً</option>
          <option value="مغلقة">مغلقة</option>
        </select>
      </label>`;
  }

  if (isB) {
    html =
      field("عنوان البنر", "title", item?.title, "text", true) +
      imageFields(item, type) +
      field("الرابط عند الضغط", "link", item?.link, "url") +
      field("ترتيب الظهور (الأصغر أولاً)", "order", item?.order ?? 0, "number") +

      `<label class="check-label">
        <input
          type="checkbox"
          name="active"
          ${item?.active !== false ? "checked" : ""}
        >
        إظهار البنر في الموقع
      </label>`;
  }

  if (isA) {
    html =
      field("عنوان المقال", "title", item?.title, "text", true) +
      area("محتوى المقال", "body", item?.body);
  }

  $("#editorForm").innerHTML =
    html +
    `<button class="btn btn-primary full" type="submit">حفظ البيانات</button>
     <div class="form-message" id="editorMessage"></div>`;

  const form = $("#editorForm");

  if (item?.funding) form.elements.funding.value = item.funding;
  if (item?.status) form.elements.status.value = item.status;

  if (isS || isB) setupImageEditor(form);

  $("#editorModal").classList.remove("hidden");
}

/* =========================================
   أزرار الإضافة
========================================= */

$("#addScholarshipBtn").onclick = () => {
  if (requireAdmin()) openEditor("scholarships");
};

$("#addBannerBtn").onclick = () => {
  if (requireAdmin()) openEditor("banners");
};

$("#addArticleBtn").onclick = () => {
  if (requireAdmin()) openEditor("articles");
};

/* =========================================
   أزرار التعديل والحذف
========================================= */

document.body.addEventListener("click", e => {
  if (!requireAdmin()) return;

  const edit = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-delete]");

  if (edit) {
    const arr = {
      scholarships,
      banners,
      articles
    }[edit.dataset.edit];

    if (!arr) return;

    const item = arr.find(x => x.id === edit.dataset.id);

    if (item) {
      openEditor(edit.dataset.edit, item);
    }
  }

  if (del) {
    removeItem(del.dataset.delete, del.dataset.id);
  }
});

async function removeItem(type, id) {
  if (!requireAdmin()) return;

  if (!confirm("هل أنت متأكد من الحذف؟")) return;

  try {
    await deleteDoc(doc(db, type, id));

    toast("تم الحذف بنجاح");
    await loadAll();

  } catch (e) {
    console.error(e);
    toast("تعذر الحذف. تحقق من الصلاحيات.");
  }
}

/* =========================================
   رفع الصور
========================================= */

async function uploadImage(file, folder) {
  if (!requireAdmin()) {
    throw new Error("ليس لديك صلاحية رفع الصور.");
  }

  if (!file) return "";

  if (!file.type.startsWith("image/")) {
    throw new Error("الملف المحدد ليس صورة.");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("حجم الصورة أكبر من 5 ميجابايت.");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${folder}/${Date.now()}-${safeName}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file, {
    contentType: file.type
  });

  return await getDownloadURL(storageRef);
}

/* =========================================
   حفظ بيانات المحرر
========================================= */

$("#editorForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!requireAdmin()) return;

  const form = e.currentTarget;
  const message = $("#editorMessage");
  const submitButton = form.querySelector('button[type="submit"]');

  message.textContent = "";

  const data = new FormData(form);
  const obj = {};

  for (const [key, value] of data.entries()) {
    if (
      key !== "imageFile" &&
      key !== "imageMode" &&
      key !== "degree"
    ) {
      obj[key] = value;
    }
  }

  if (kind === "scholarships") {
    obj.degree = data.getAll("degree");
    obj.order = 0;
    obj.createdAt = editing?.createdAt || serverTimestamp();
  }

  if (kind === "banners") {
    obj.order = Number(obj.order || 0);
    obj.active = form.elements.active.checked;
  }

  if (kind === "articles") {
    obj.createdAt = editing?.createdAt || serverTimestamp();
  }

  if (kind === "scholarships" || kind === "banners") {
    const mode = form.elements.imageMode.value;
    const file = form.elements.imageFile.files[0];

    try {
      if (mode === "upload" && file) {
        submitButton.disabled = true;
        submitButton.textContent = "جارٍ رفع الصورة...";

        obj.image = await uploadImage(
          file,
          kind === "scholarships" ? "scholarships" : "banners"
        );

      } else {
        obj.image =
          form.elements.image.value.trim() ||
          editing?.image ||
          "";
      }

      if (!obj.image) {
        message.textContent = "أضف رابط صورة أو ارفع صورة من جهازك.";
        return;
      }

    } catch (error) {
      console.error(error);
      message.textContent = error.message || "تعذر رفع الصورة.";
      return;
    }
  }

  if (kind === "scholarships" && obj.degree.length === 0) {
    message.textContent = "اختر درجة علمية واحدة على الأقل.";
    return;
  }

  try {
    submitButton.disabled = true;
    submitButton.textContent = "جارٍ الحفظ...";

    if (editing) {
      await updateDoc(doc(db, kind, editing.id), obj);
    } else {
      await addDoc(collection(db, kind), obj);
    }

    $("#editorModal").classList.add("hidden");

    toast("تم حفظ البيانات بنجاح");

    await loadAll();

  } catch (error) {
    console.error(error);

    message.textContent =
      "حدث خطأ أثناء الحفظ. تحقق من إعدادات Firebase وقواعد الوصول.";

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "حفظ البيانات";
  }
});

/* =========================================
   إغلاق النوافذ
========================================= */

document.querySelectorAll("[data-close]").forEach(button => {
  button.onclick = () => {
    const target = $("#" + button.dataset.close);
    if (target) target.classList.add("hidden");
  };
});

/* =========================================
   إعدادات الموقع
========================================= */

$("#settingsForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!requireAdmin()) return;

  try {
    await setDoc(doc(db, "settings", "general"), {
      siteName: $("#siteName").value,
      siteDescription: $("#siteDescription").value,
      siteLogo: $("#siteLogo").value,
      contactEmail: $("#contactEmail").value
    }, { merge: true });

    $("#settingsMessage").textContent = "تم حفظ الإعدادات.";

  } catch (e) {
    console.error(e);
    $("#settingsMessage").textContent = "تعذر الحفظ.";
  }
});

/* =========================================
   تسجيل الخروج
========================================= */

$("#logoutBtn").onclick = async () => {
  try {
    await signOut(auth);
    location.reload();
  } catch (error) {
    console.error(error);
    toast("تعذر تسجيل الخروج.");
  }
};

/* =========================================
   تسجيل دخول المدير
========================================= */

$("#adminLoginForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!firebaseReady) {
    $("#adminLoginError").textContent =
      "أكمل إعداد Firebase في firebase-config.js أولاً.";
    return;
  }

  const email = $("#adminLoginEmail").value.trim();
  const password = $("#adminLoginPassword").value;

  $("#adminLoginError").textContent = "";

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    if (!isAdminUser(credential.user)) {
      await signOut(auth);

      $("#adminLoginError").textContent =
        "هذا الحساب ليس لديه صلاحية دخول لوحة الإدارة.";

      return;
    }

  } catch (err) {
    console.error(err);

    $("#adminLoginError").textContent =
      "بيانات الدخول غير صحيحة أو لم يتم تفعيل الحساب.";
  }
});

/* =========================================
   التحقق من جلسة المستخدم
========================================= */

if (firebaseReady) {
  onAuthStateChanged(auth, async user => {
    if (user && isAdminUser(user)) {
      currentAdmin = true;

      $("#adminLoginScreen").classList.add("hidden");
      $("#adminApp").classList.remove("hidden");

      $("#adminUserEmail").textContent = user.email || "";

      try {
        await loadAll();
      } catch (error) {
        console.error(error);
        toast("تعذر تحميل البيانات. تحقق من قواعد Firestore.");
      }

    } else {
      currentAdmin = false;

      $("#adminLoginScreen").classList.remove("hidden");
      $("#adminApp").classList.add("hidden");

      if (user) {
        $("#adminLoginError").textContent =
          "هذا الحساب مخصص للطلاب ولا يملك صلاحية الإدارة.";

        try {
          await signOut(auth);
        } catch (error) {
          console.error(error);
        }
      }
    }
  });

} else {
  currentAdmin = false;

  $("#adminLoginScreen").classList.remove("hidden");
  $("#adminApp").classList.add("hidden");

  $("#adminLoginError").textContent =
    "أكمل إعداد Firebase في firebase-config.js أولاً.";
}
