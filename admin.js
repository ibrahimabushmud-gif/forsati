import { db, auth, storage, firebaseReady } from "./firebase.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, setDoc, getDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
const $=s=>document.querySelector(s);let scholarships=[],banners=[],articles=[],editing=null,kind="scholarships";
const titles={overview:"نظرة عامة",scholarships:"إدارة المنح",banners:"البنرات الإعلانية",articles:"المقالات",settings:"إعدادات الموقع"};
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),3000)}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function showTab(tab){document.querySelectorAll(".admin-tab").forEach(x=>x.classList.toggle("active",x.id==="tab-"+tab));document.querySelectorAll(".admin-nav button").forEach(x=>x.classList.toggle("active",x.dataset.tab===tab));$("#adminPageTitle").textContent=titles[tab];}
document.querySelectorAll(".admin-nav button").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.go)));
function requireFirebase(){if(!firebaseReady){toast("أكمل إعداد Firebase أولاً حسب ملف README.");return false}return true}
async function loadAll(){
 if(!requireFirebase())return;
 const [s,b,a]=await Promise.all([getDocs(query(collection(db,"scholarships"),orderBy("createdAt","desc"))),getDocs(query(collection(db,"banners"),orderBy("order","asc"))),getDocs(query(collection(db,"articles"),orderBy("createdAt","desc")))]);
 scholarships=s.docs.map(d=>({id:d.id,...d.data()}));banners=b.docs.map(d=>({id:d.id,...d.data()}));articles=a.docs.map(d=>({id:d.id,...d.data()}));renderAll();
}
function renderAll(){
 $("#statScholarships").textContent=scholarships.length;$("#statBanners").textContent=banners.filter(x=>x.active!==false).length;$("#statArticles").textContent=articles.length;
 $("#scholarshipTable").innerHTML=scholarships.map(s=>`<tr><td>${esc(s.title)}</td><td>${esc(s.country)}</td><td>${esc(s.degree)}</td><td>${esc(s.deadline)}</td><td><span class="status">${esc(s.status||"مفتوحة")}</span></td><td><button class="table-action" data-edit="scholarships" data-id="${s.id}">تعديل</button><button class="table-action danger" data-delete="scholarships" data-id="${s.id}">حذف</button></td></tr>`).join("")||'<tr><td colspan="6">لا توجد منح بعد.</td></tr>';
 $("#bannerAdminList").innerHTML=banners.map(b=>`<div class="banner-admin-card"><img src="${esc(b.image)}" alt=""><div class="banner-admin-info"><strong>${esc(b.title||"بنر بدون عنوان")}</strong><small>الترتيب: ${b.order||0} · ${b.active===false?"مخفي":"ظاهر"}</small></div><button class="table-action" data-edit="banners" data-id="${b.id}">تعديل</button><button class="table-action danger" data-delete="banners" data-id="${b.id}">حذف</button></div>`).join("")||'<p class="muted">لم تتم إضافة بنرات بعد.</p>';
 $("#articleTable").innerHTML=articles.map(a=>`<tr><td>${esc(a.title)}</td><td>${a.createdAt?.toDate?a.createdAt.toDate().toLocaleDateString("ar"): "—"}</td><td><button class="table-action" data-edit="articles" data-id="${a.id}">تعديل</button><button class="table-action danger" data-delete="articles" data-id="${a.id}">حذف</button></td></tr>`).join("")||'<tr><td colspan="3">لا توجد مقالات بعد.</td></tr>';
}
function field(label,name,value="",type="text",required=false){return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?"required":""}></label>`}
function area(label,name,value=""){return `<label>${label}<textarea name="${name}" rows="3">${esc(value)}</textarea></label>`}
function openEditor(type,item=null){
 kind=type;editing=item;const isS=type==="scholarships",isB=type==="banners",isA=type==="articles";
 $("#editorTitle").textContent=(item?"تعديل ":"إضافة ")+(isS?"منحة":isB?"بنر":"مقال");
 let html="";
 if(isS)html=field("اسم المنحة","title",item?.title,"text",true)+field("الدولة","country",item?.country,"text",true)+field("الجامعة / الجهة","university",item?.university)+`<label>الدرجة العلمية<select name="degree"><option>بكالوريوس</option><option>ماجستير</option><option>دكتوراه</option><option>دبلوم</option><option>تدريب</option></select></label>`+`<label>نوع التمويل<select name="funding"><option>ممولة بالكامل</option><option>تمويل جزئي</option><option>غير محدد</option></select></label>`+field("آخر موعد للتقديم","deadline",item?.deadline,"date")+field("رابط صورة المنحة","image",item?.image)+field("رابط التقديم الرسمي","applyUrl",item?.applyUrl,"url",true)+area("وصف المنحة","description",item?.description)+area("الشروط والأوراق المطلوبة","requirements",item?.requirements)+field("متطلبات اللغة","language",item?.language)+`<label>الحالة<select name="status"><option>مفتوحة</option><option>مغلقة</option><option>قريباً</option></select></label>`;
 if(isB)html=field("عنوان البنر","title",item?.title,"text",true)+`<label>مصدر الصورة<select name="imageMode"><option value="url">رابط صورة مباشر</option><option value="upload">رفع صورة من الجهاز</option></select></label>`+field("رابط الصورة","image",item?.image,"url")+`<label>رفع ملف الصورة<input type="file" name="imageFile" accept="image/*"></label>`+field("الرابط عند الضغط","link",item?.link,"url")+field("ترتيب الظهور (الأصغر أولاً)","order",item?.order??0,"number")+`<label class="check-label"><input type="checkbox" name="active" ${item?.active!==false?"checked":""}> إظهار البنر في الموقع</label>`;
 if(isA)html=field("عنوان المقال","title",item?.title,"text",true)+area("محتوى المقال","body",item?.body);
 $("#editorForm").innerHTML=html+`<button class="btn btn-primary full">حفظ البيانات</button><div class="form-message" id="editorMessage"></div>`;
 if(item?.degree)$("#editorForm [name=degree]").value=item.degree;if(item?.funding)$("#editorForm [name=funding]").value=item.funding;if(item?.status)$("#editorForm [name=status]").value=item.status;
 $("#editorModal").classList.remove("hidden");
}
$("#addScholarshipBtn").onclick=()=>openEditor("scholarships");$("#addBannerBtn").onclick=()=>openEditor("banners");$("#addArticleBtn").onclick=()=>openEditor("articles");
document.body.addEventListener("click",e=>{const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");if(edit){const arr={scholarships,banners,articles}[edit.dataset.edit];openEditor(edit.dataset.edit,arr.find(x=>x.id===edit.dataset.id))}if(del)removeItem(del.dataset.delete,del.dataset.id)});
async function removeItem(type,id){if(!confirm("هل أنت متأكد من الحذف؟"))return;try{await deleteDoc(doc(db,type,id));toast("تم الحذف");await loadAll()}catch(e){toast("تعذر الحذف")}}
$("#editorForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!requireFirebase())return;const form=e.currentTarget,data=new FormData(form),obj={};
 for(const [k,v] of data.entries())if(k!=="imageFile"&&k!=="imageMode")obj[k]=v;
 if(kind==="scholarships"){obj.order=0;obj.createdAt=editing?.createdAt||serverTimestamp()}
 if(kind==="banners"){
  obj.order=Number(obj.order||0);obj.active=form.elements.active.checked;
  const file=form.elements.imageFile.files[0];
  if(file){const path=`banners/${Date.now()}-${file.name}`;const r=ref(storage,path);await uploadBytes(r,file);obj.image=await getDownloadURL(r)}
  if(!obj.image){$("#editorMessage").textContent="أدخل رابط صورة أو ارفع ملفاً.";return}
 }
 if(kind==="articles")obj.createdAt=editing?.createdAt||serverTimestamp();
 try{if(editing)await updateDoc(doc(db,kind,editing.id),obj);else await addDoc(collection(db,kind),obj);$("#editorModal").classList.add("hidden");toast("تم حفظ البيانات بنجاح");await loadAll()}catch(err){console.error(err);$("#editorMessage").textContent="حدث خطأ أثناء الحفظ. تحقق من إعدادات Firebase."}
});
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$("#"+b.dataset.close).classList.add("hidden"));
$("#settingsForm").addEventListener("submit",async e=>{e.preventDefault();if(!requireFirebase())return;try{await setDoc(doc(db,"settings","general"),{siteName:$("#siteName").value,siteDescription:$("#siteDescription").value,siteLogo:$("#siteLogo").value,contactEmail:$("#contactEmail").value},{merge:true});$("#settingsMessage").textContent="تم حفظ الإعدادات."}catch(e){$("#settingsMessage").textContent="تعذر الحفظ."}});
$("#logoutBtn").onclick=()=>signOut(auth).then(()=>location.reload());
$("#adminLoginForm").addEventListener("submit",async e=>{e.preventDefault();if(!requireFirebase())return;try{await signInWithEmailAndPassword(auth,$("#adminLoginEmail").value,$("#adminLoginPassword").value)}catch(err){$("#adminLoginError").textContent="بيانات الدخول غير صحيحة أو لم يتم تفعيل الحساب."}});
if(firebaseReady){onAuthStateChanged(auth,user=>{if(user){$("#adminLoginScreen").classList.add("hidden");$("#adminApp").classList.remove("hidden");$("#adminUserEmail").textContent=user.email||"";loadAll().catch(e=>{console.error(e);toast("تحقق من إعدادات Firestore")})}else{$("#adminLoginScreen").classList.remove("hidden");$("#adminApp").classList.add("hidden")}})}else{$("#adminLoginError").textContent="أكمل إعداد Firebase في firebase-config.js أولاً."}