import { db, auth, firebaseReady } from "./firebase.js";
import { collection, getDocs, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = s => document.querySelector(s);
let scholarships = [], banners = [], selectedCategory = "";
const demoScholarships = [
 {id:"demo1",title:"منحة الحكومة التركية",country:"تركيا",university:"جامعات تركية",degree:"بكالوريوس",funding:"ممولة بالكامل",deadline:"2027-02-20",description:"فرصة للطلاب الدوليين للدراسة في الجامعات التركية.",requirements:"شهادة الثانوية، كشف علامات، جواز سفر، رسالة دافع.",language:"تختلف حسب البرنامج",applyUrl:"https://www.turkiyeburslari.gov.tr/",image:"",status:"مفتوحة"},
 {id:"demo2",title:"منح إيراسموس موندوس",country:"دول الاتحاد الأوروبي",university:"جامعات أوروبية متعددة",degree:"ماجستير",funding:"ممولة بالكامل",deadline:"2027-01-15",description:"برامج ماجستير مشتركة في جامعات أوروبية.",requirements:"شهادة بكالوريوس، سيرة ذاتية، رسالة دافع، توصيات.",language:"حسب البرنامج",applyUrl:"https://erasmus-plus.ec.europa.eu/",image:"",status:"مفتوحة"},
 {id:"demo3",title:"منحة جامعة دولية للبحث",country:"متعدد",university:"جامعات متعددة",degree:"دكتوراه",funding:"تمويل جزئي",deadline:"2027-03-01",description:"فرص بحثية لطلبة الدكتوراه في مجالات متنوعة.",requirements:"شهادة ماجستير ومقترح بحثي.",language:"حسب الجامعة",applyUrl:"https://www.scholarshipportal.com/",image:"",status:"مفتوحة"}
];
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),3000)}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadData(){
 if(!firebaseReady){scholarships=demoScholarships;banners=[];renderScholarships();renderBanners();$("#heroScholarshipCount").textContent=scholarships.length;return}
 try{
  const [s,b]=await Promise.all([getDocs(query(collection(db,"scholarships"),orderBy("createdAt","desc"),limit(60))),getDocs(query(collection(db,"banners"),orderBy("order","asc")))]);
  scholarships=s.docs.map(d=>({id:d.id,...d.data()}));banners=b.docs.map(d=>({id:d.id,...d.data()}));
 }catch(e){console.error(e);scholarships=demoScholarships;banners=[];toast("تعذر تحميل البيانات. تحقق من إعدادات Firebase وقواعد الوصول.");}
 renderScholarships();renderBanners();$("#heroScholarshipCount").textContent=scholarships.length;
}
function renderScholarships(){
 const term=($("#searchInput")?.value||"").trim().toLowerCase(),degree=$("#degreeFilter")?.value||"";
 const list=scholarships.filter(s=>(!selectedCategory||s.funding===selectedCategory||s.degree===selectedCategory)&&(!degree||s.degree===degree)&&(!term||[s.title,s.country,s.university,s.degree,s.description].join(" ").toLowerCase().includes(term)));
 $("#scholarshipGrid").innerHTML=list.map(s=>`<article class="scholarship-card"><div class="scholarship-image" style="${s.image?`background-image:url('${esc(s.image)}')`:""}"><span>${esc(s.funding||"فرصة تعليمية")}</span><b>🎓</b></div><div class="scholarship-content"><div class="card-meta"><span>🌍 ${esc(s.country||"دولي")}</span><span>${esc(s.degree||"")}</span></div><h3>${esc(s.title)}</h3><p>${esc(s.university||"جهة مانحة")}</p><div class="card-deadline"><span>آخر موعد للتقديم</span><strong>${esc(s.deadline||"راجع الموقع الرسمي")}</strong></div><a class="card-link" href="${esc(s.applyUrl||"#")}" target="_blank" rel="noopener">تفاصيل وطريقة التقديم <span>←</span></a></div></article>`).join("");
 $("#emptyState").classList.toggle("hidden",list.length!==0);
}
function renderBanners(){
 const el=$("#bannerSlider");
 if(!banners.length){el.innerHTML=`<div class="banner-placeholder"><span>مساحة البنرات الإعلانية</span><small>يمكن لمدير الموقع إضافة البنرات من لوحة الإدارة</small></div>`;$("#bannerDots").innerHTML="";return}
 el.innerHTML=banners.filter(b=>b.active!==false).map(b=>`<a class="banner-slide" href="${esc(b.link||"#")}" target="${b.link?"_blank":"_self"}" rel="noopener" style="background-image:url('${esc(b.image||"")}')"><span>${esc(b.title||"فرصة مميزة")}</span></a>`).join("");
 $("#bannerDots").innerHTML=banners.filter(b=>b.active!==false).map((_,i)=>`<i class="${i===0?"active":""}"></i>`).join("");
}
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();renderScholarships()});
$("#categoryChips").addEventListener("click",e=>{const b=e.target.closest("button[data-category]");if(!b)return;selectedCategory=b.dataset.category;document.querySelectorAll(".chip").forEach(x=>x.classList.toggle("active",x===b));renderScholarships()});
document.querySelectorAll(".category-card").forEach(a=>a.addEventListener("click",()=>{selectedCategory=a.dataset.degree;$("#degreeFilter").value=selectedCategory;renderScholarships()}));
$("#menuToggle").addEventListener("click",()=>$("#mainNav").classList.toggle("open"));
$("#loginOpen").addEventListener("click",()=>$("#loginModal").classList.remove("hidden"));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$("#"+b.dataset.close).classList.add("hidden")));
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!firebaseReady){$("#loginMessage").textContent="أكمل إعداد Firebase أولاً، ثم سجّل الدخول من صفحة admin.html.";return}try{await signInWithEmailAndPassword(auth,$("#adminEmail").value,$("#adminPassword").value);location.href="admin.html"}catch(err){$("#loginMessage").textContent="تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور."}});
$("#year").textContent=new Date().getFullYear();
loadData();