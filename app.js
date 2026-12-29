const KEY='at-jesus-feet-v1';
const SB_URL='https://ucswynbqdrugqgumtgrr.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVjc3d5bmJxZHJ1Z3FndW10Z3JyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NjE1NzIsImV4cCI6MjExNDAzNzU3Mn0.ERFtZsNO4AD-8KttgETq3PsefvR33DeHHguaPqN3mAI';
const ROW_ID='at-jesus-feet';
function sbHeaders(extra){return Object.assign({'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},extra||{})}
async function pullRemote(){try{const r=await fetch(SB_URL+'/rest/v1/app_state?id=eq.'+ROW_ID+'&select=data',{headers:sbHeaders()});if(!r.ok)return null;const rows=await r.json();return rows.length?rows[0].data:null}catch(e){return null}}
let pushPending=false,dirty=false;
async function pushRemote(){
 if(pushPending){dirty=true;return false}
 pushPending=true;
 try{
  const data=Object.assign({},db);delete data.session;
  const r=await fetch(SB_URL+'/rest/v1/app_state',{method:'POST',headers:sbHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({id:ROW_ID,data:data,updated_at:new Date().toISOString()})});
  if(!r.ok)throw new Error('push '+r.status);
  dirty=false;return true;
 }catch(e){dirty=true;return false}
 finally{pushPending=false;if(dirty)setTimeout(()=>{if(dirty)pushRemote()},3000)}
}
function toast(text,type){
 let t=document.getElementById('toast');
 if(!t){t=document.createElement('div');t.id='toast';document.body.appendChild(t)}
 t.textContent=text;t.className='toast show '+(type||'ok');
 clearTimeout(t._h);t._h=setTimeout(()=>{t.className='toast'},3500);
}
function setBusy(btn,busy,label){
 if(!btn)return;
 if(busy){btn.dataset.label=btn.textContent;btn.disabled=true;btn.textContent=label||'جارٍ الحفظ…'}
 else{btn.disabled=false;if(btn.dataset.label)btn.textContent=btn.dataset.label}
}
async function saveAndReport(btn,okText){
 setBusy(btn,true);
 const ok=await save();
 setBusy(btn,false);
 toast(ok?okText:'حُفظ على الجهاز، وستتم المزامنة عند عودة الاتصال.',ok?'ok':'warn');
 return ok;
}
const SERVICES=['الرياضة الروحية','الوعظ','الترنيم','العزف','الميديا','الاستقبال','الشبيبة الناشئة','الشبيبة الثانوية','الشبيبة الجامعية','خدمة الأولاد','التصوير'];
const ROLES=['الترنيم','الوعظ','العزف','الميديا','التصوير','الاستقبال','الأولاد'];
let db=load();
let stack=[{screen:'home'}];
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;render()});
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
function seed(){return {pastor:null,members:[],schedule:{month:'2027-01',rows:[]},notifications:[],session:null,_rev:0}}
if(!db)db=seed();
function save(){db._rev=(db._rev||0)+1;dirty=true;try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}return pushRemote()}
function uid(){return Math.random().toString(36).slice(2,10)}
function esc(s){return String(s==null?'':s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]))}
function me(){if(!db.session)return null;if(db.session.type==='pastor')return db.pastor;return db.members.find(m=>m.id===db.session.id)||null}
function isPastor(){return !!(db.session&&db.session.type==='pastor')}
function nav(screen,params){stack.push(Object.assign({screen:screen},params||{}));render()}
function back(){if(stack.length>1)stack.pop();render()}
function goTab(screen){stack=[{screen:screen}];render()}
function fmtDate(iso){if(!iso)return '—';try{return new Date(iso).toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'})}catch(e){return iso}}
function isOnline(x){const t=x&&(x.lastSeen||x.lastLogin);return !!t&&(Date.now()-new Date(t).getTime()<60000)}
function agoText(iso){
 if(!iso)return 'لم يظهر بعد';
 const sec=Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/1000));
 if(sec<60)return 'الآن';
 const min=Math.floor(sec/60);
 if(min<60)return 'منذ '+(min===1?'دقيقة':min===2?'دقيقتين':min+' دقيقة');
 const hr=Math.floor(min/60);
 if(hr<24)return 'منذ '+(hr===1?'ساعة':hr===2?'ساعتين':hr+' ساعة');
 const day=Math.floor(hr/24);
 return 'منذ '+(day===1?'يوم':day===2?'يومين':day+' يوم');
}
function presenceHTML(x){
 if(isOnline(x))return '<span class="presence online"><span class="dot"></span>متصل الآن</span>';
 const t=x.lastSeen||x.lastLogin;
 return '<span class="presence offline"><span class="dot"></span>'+(t?'آخر ظهور '+agoText(t):'لم يدخل بعد')+'</span>';
}
function onlineCount(){return db.members.filter(isOnline).length}
function logoSVG(size){return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-label="شعار الكنيسة"><circle cx="50" cy="50" r="47" fill="#fff" stroke="#1e7a46" stroke-width="4"/><path d="M50 14v34M36 27h28" stroke="#1e7a46" stroke-width="7" stroke-linecap="round"/><path d="M22 62c9-6 19-6 28 0 9-6 19-6 28 0v16c-9-6-19-6-28 0-9-6-19-6-28 0z" fill="none" stroke="#1e7a46" stroke-width="4" stroke-linejoin="round"/><path d="M50 62v16" stroke="#1e7a46" stroke-width="3"/></svg>`}
function sundays(month){const[y,m]=month.split('-').map(Number);const out=[];const d=new Date(y,m-1,1);while(d.getMonth()===m-1){if(d.getDay()===0)out.push(y+'-'+String(m).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));d.setDate(d.getDate()+1)}return out}
function ensureSchedule(){const dates=sundays(db.schedule.month);const old={};db.schedule.rows.forEach(r=>old[r.date]=r.assignments);db.schedule.rows=dates.map(date=>({date:date,assignments:old[date]||{}}))}
function myNotifications(){const m=me();if(!m)return[];if(isPastor())return db.notifications;return db.notifications.filter(n=>n.target==='الكل'||m.services.includes(n.target))}
function captureInputs(){
 const vals={};
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{vals[el.id]=el.value});
 document.querySelectorAll('#app input.mSvc').forEach(el=>{vals['svc:'+el.value]=el.checked});
 if(vals.pCode&&!vals.loginCode)vals.loginCode=vals.pCode;
 if(vals.pPin&&!vals.loginPin)vals.loginPin=vals.pPin;
 return vals;
}
function restoreInputs(vals){
 if(!vals)return;
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{if(vals[el.id]!==undefined&&vals[el.id]!=='')el.value=vals[el.id]});
 document.querySelectorAll('#app input.mSvc').forEach(el=>{if(vals['svc:'+el.value]!==undefined)el.checked=vals['svc:'+el.value]});
}
function render(preserve){
 const savedInputs=preserve?captureInputs():null;
 const app=document.getElementById('app');const top=document.getElementById('topbar');const navEl=document.getElementById('bottomnav');
 const m=me();
 if(!m){top.innerHTML='';navEl.innerHTML='';app.innerHTML=db.pastor?loginHTML():setupHTML();bindAuth();restoreInputs(savedInputs);return}
 const cur=stack[stack.length-1];
 top.innerHTML=`<div class="brand">${logoSVG(52)}<div><div class="title">عند قدمي يسوع</div><div class="sub">الكنيسة المعمدانية الإنجيلية — باب السباع</div></div></div><div class="who"><div>${esc(m.name)}</div><span class="badge">${isPastor()?'الراعي':'عضو'}</span></div>`;
 const tabs=[['home','الخدمات'],['schedule','المناوبات'],['notifications','الإشعارات']];
 if(isPastor())tabs.push(['members','الأعضاء'],['joined','المنضمون']);
 tabs.push(['settings','الإعدادات']);
 navEl.innerHTML=tabs.map(t=>`<button class="tab ${cur.screen===t[0]?'active':''}" data-tab="${t[0]}">${t[1]}</button>`).join('');
 navEl.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>goTab(b.dataset.tab));
 let html='';
 if(cur.screen==='home')html=homeHTML();
 else if(cur.screen==='service')html=serviceHTML(cur.name);
 else if(cur.screen==='schedule')html=scheduleHTML();
 else if(cur.screen==='notifications')html=notificationsHTML();
 else if(cur.screen==='members')html=membersHTML();
 else if(cur.screen==='memberForm')html=memberFormHTML(cur.id);
 else if(cur.screen==='joined')html=joinedHTML();
 else if(cur.screen==='settings')html=settingsHTML();
 app.innerHTML=html;bind(cur);restoreInputs(savedInputs);
}
function backBtn(){return stack.length>1?`<button class="back" id="backBtn">→ رجوع</button>`:''}
function loginHTML(){return `<div class="auth">${logoSVG(110)}<h1>عند قدمي يسوع</h1><p class="sub">الكنيسة المعمدانية الإنجيلية — باب السباع</p><h2>تنظيم خدمة الكنيسة</h2>
<p class="note">العضو يدخل برقم تعريفه ورمزه الشخصي الواحد الذي يرسله له الراعي، وهو نفسه لكل الخدمات التي يخدم فيها.</p>
<label>رقم التعريف<input id="loginCode" inputmode="numeric" autocomplete="username"></label>
<label>الرمز الشخصي<input id="loginPin" type="password" autocomplete="current-password"></label>
<p class="err" id="authErr"></p><button class="primary" id="loginBtn">دخول</button></div>`}
function setupHTML(){return `<div class="auth">${logoSVG(110)}<h1>عند قدمي يسوع</h1><p class="sub">الكنيسة المعمدانية الإنجيلية — باب السباع</p>
<h2>أول خطوة: إنشاء حساب الراعي</h2><p class="note">الراعي هو المشرف الرئيسي، وهو من يضيف الأعضاء ويرسل لكل عضو رقم تعريفه ورمزه الشخصي.</p>
<label>اسم الراعي<input id="pName"></label>
<label>رقم تعريف الراعي<input id="pCode" inputmode="numeric"></label>
<label>رمز الراعي الشخصي<input id="pPin" type="password"></label>
<p class="err" id="authErr"></p><button class="primary" id="setupBtn">إنشاء حساب الراعي</button></div>`}
function bindAuth(){
 const login=document.getElementById('loginBtn');
 if(login)login.onclick=async()=>{
  const code=document.getElementById('loginCode').value.trim(),pin=document.getElementById('loginPin').value.trim();
  const err=document.getElementById('authErr');
  if(!code||!pin){err.textContent='أدخل رقم التعريف والرمز الشخصي.';return}
  setBusy(login,true,'جارٍ الدخول…');err.textContent='';
  await syncFromRemote(true);
  const codeEl=document.getElementById('loginCode'),pinEl=document.getElementById('loginPin');
  if(codeEl)codeEl.value=code;if(pinEl)pinEl.value=pin;
  if(db.pastor&&db.pastor.code===code&&db.pastor.pin===pin){db.pastor.lastLogin=new Date().toISOString();db.pastor.lastSeen=db.pastor.lastLogin;db.session={type:'pastor'};await save();stack=[{screen:'home'}];render();toast('أهلًا بك، تم الدخول بنجاح.');return}
  const mem=db.members.find(x=>x.code===code&&x.pin===pin);
  if(mem){const now=new Date().toISOString();if(!mem.joinedAt)mem.joinedAt=now;mem.lastLogin=now;mem.lastSeen=now;db.session={type:'member',id:mem.id};await save();stack=[{screen:'home'}];render();toast('أهلًا بك، تم الدخول بنجاح.');return}
  setBusy(login,false);
  const err2=document.getElementById('authErr');if(err2)err2.textContent='رقم التعريف أو الرمز غير صحيح. تأكد وحاول مجددًا.';
  toast('لم يتم الدخول: رقم التعريف أو الرمز غير صحيح.','err');
 };
 const setup=document.getElementById('setupBtn');
 if(setup)setup.onclick=async()=>{
  const name=document.getElementById('pName').value.trim(),code=document.getElementById('pCode').value.trim(),pin=document.getElementById('pPin').value.trim();
  if(!name||!code||!pin){document.getElementById('authErr').textContent='املأ كل الحقول.';toast('املأ كل الحقول أولًا.','err');return}
  setBusy(setup,true,'جارٍ الإنشاء…');
  await syncFromRemote(true);
  if(db.pastor){render(true);toast('يوجد حساب راعٍ من قبل، ادخل برقمك ورمزك.','warn');return}
  const now=new Date().toISOString();
  db.pastor={name:name,code:code,pin:pin,joinedAt:now,lastLogin:now,lastSeen:now};db.session={type:'pastor'};
  const ok=await save();stack=[{screen:'home'}];render();
  toast(ok?'تم إنشاء حساب الراعي بنجاح.':'حُفظ على الجهاز، وستتم المزامنة عند عودة الاتصال.',ok?'ok':'warn');
 };
}
function homeHTML(){
 const m=me();
 return `<h2>خدمات الكنيسة</h2>${!isPastor()?`<p class="note">خدماتك: ${m.services.length?m.services.map(esc).join('، '):'لا خدمة معيّنة بعد'}</p>`:''}
 <div class="grid">${SERVICES.map(s=>{const n=db.members.filter(x=>x.services.includes(s)).length;const mine=!isPastor()&&m.services.includes(s);
 return `<button class="card svc" data-service="${esc(s)}"><b>${esc(s)}</b><span>${n?n+' عضو':'فارغة حاليًا'}</span>${mine?'<span class="badge gold">أخدم فيها ★</span>':''}</button>`}).join('')}</div>`;
}
function serviceHTML(name){
 const list=db.members.filter(x=>x.services.includes(name));
 return `${backBtn()}<h2>${esc(name)}</h2><p class="note">${list.length} عضو في هذه الخدمة</p>
 ${list.length?list.map(x=>`<div class="card row"><b>${esc(x.name)}</b><span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></div>`).join(''):'<p class="empty">لا أعضاء معيّنين في هذه الخدمة بعد.</p>'}
 ${isPastor()?`<button class="primary" id="addToService">إضافة عضو جديد لهذه الخدمة</button>`:''}`;
}
function scheduleHTML(){
 ensureSchedule();const m=me();
 const myDuties=[];
 db.schedule.rows.forEach(r=>ROLES.forEach(role=>{if(r.assignments[role]===m.name)myDuties.push(r.date+' — '+role)}));
 return `<h2>مناوبات آحاد الشهر</h2>
 ${isPastor()?`<label>الشهر<input type="month" id="monthInput" value="${db.schedule.month}"></label>`:''}
 ${myDuties.length?`<div class="card gold-bg"><b>مناوباتي:</b><br>${myDuties.map(esc).join('<br>')}</div>`:''}
 ${db.schedule.rows.map((r,i)=>`<div class="card"><b>الأحد ${esc(r.date)}</b>
 ${ROLES.map(role=>isPastor()
   ?`<label class="roleRow">${role}<select data-row="${i}" data-role="${role}"><option value="">—</option>${db.members.map(x=>`<option ${r.assignments[role]===x.name?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`
   :`<div class="row"><span>${role}</span><b class="${r.assignments[role]===m.name?'mine':''}">${esc(r.assignments[role]||'—')}</b></div>`).join('')}
 </div>`).join('')}`;
}
function notificationsHTML(){
 const list=myNotifications().slice().reverse();
 return `<h2>الإشعارات</h2>
 ${isPastor()?`<div class="card"><h3>إرسال إشعار</h3>
 <label>إلى<select id="nTarget"><option>الكل</option>${SERVICES.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label>
 <label>النص<textarea id="nText" rows="3"></textarea></label>
 <p class="err" id="notifErr"></p><button class="primary" id="sendNotif">إرسال الإشعار</button></div>`:''}
 ${list.length?list.map(n=>`<div class="card"><div class="row"><span class="badge gold">${esc(n.target)}</span><span class="sub">${fmtDate(n.at)}</span></div><p>${esc(n.text)}</p>
 ${isPastor()?`<button class="danger small" data-del-notif="${n.id}" aria-label="حذف الإشعار">حذف</button>`:''}</div>`).join(''):'<p class="empty">لا إشعارات بعد.</p>'}`;
}
function membersHTML(){
 return `<h2>الأعضاء (${db.members.length})</h2><p class="note"><span class="presence online"><span class="dot"></span>متصل الآن: ${onlineCount()}</span></p><button class="primary" id="addMember">إضافة عضو</button>
 ${db.members.map(x=>`<div class="card"><div class="row"><b>${esc(x.name)}</b><span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></div>
 <div class="sub">${presenceHTML(x)}</div>
 <div class="sub">رقم التعريف: ${esc(x.code)} · الرمز: ${esc(x.pin)}</div>
 <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div>
 <div class="row"><button class="small" data-edit="${x.id}">تعديل</button><button class="danger small" data-del="${x.id}" aria-label="حذف العضو">حذف</button></div></div>`).join('')||'<p class="empty">لا أعضاء بعد.</p>'}`;
}
function memberFormHTML(id){
 const x=id?db.members.find(m=>m.id===id):null;
 const preset=stack[stack.length-1].presetService;
 return `${backBtn()}<h2>${x?'تعديل عضو':'إضافة عضو'}</h2>
 <label>الاسم<input id="mName" value="${x?esc(x.name):''}"></label>
 <label>رقم التعريف<input id="mCode" inputmode="numeric" value="${x?esc(x.code):''}"></label>
 <label>الرمز الشخصي<input id="mPin" value="${x?esc(x.pin):''}"></label>
 <h3>الخدمات</h3>
 ${SERVICES.map(s=>`<label class="check"><input type="checkbox" class="mSvc" value="${esc(s)}" ${(x&&x.services.includes(s))||s===preset?'checked':''}> ${esc(s)}</label>`).join('')}
 <p class="err" id="formErr"></p><button class="primary" id="saveMember">حفظ</button>`;
}
function joinedHTML(){
 const joined=db.members.filter(x=>x.joinedAt),notYet=db.members.filter(x=>!x.joinedAt);
 const card=x=>`<div class="card"><div class="row"><b>${esc(x.name)}</b><span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></div>
 <div class="sub">${presenceHTML(x)}</div>
 <div class="sub">رقم التعريف: ${esc(x.code)}</div>
 <div class="sub">أول دخول: ${fmtDate(x.joinedAt)} · آخر دخول: ${fmtDate(x.lastLogin)}</div>
 <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div></div>`;
 return `<h2>المنضمون</h2>
 <div class="stats"><div class="card stat"><b>${db.members.length}</b><span>مسجّل</span></div>
 <div class="card stat"><b>${joined.length}</b><span>انضم ودخل</span></div>
 <div class="card stat"><b>${notYet.length}</b><span>لم ينضم بعد</span></div>
 <div class="card stat"><b>${onlineCount()}</b><span>متصل الآن</span></div></div>
 <h3>انضموا فعليًا (${joined.length})</h3>${joined.map(card).join('')||'<p class="empty">لا أحد بعد.</p>'}
 <h3>مسجّلون ولم ينضموا بعد (${notYet.length})</h3>${notYet.map(card).join('')||'<p class="empty">الكل انضم.</p>'}`;
}
function settingsHTML(){
 const m=me();
 return `<h2>الإعدادات</h2><div class="card"><b>${esc(m.name)}</b><div class="sub">${isPastor()?'الراعي — مشرف رئيسي':'عضو'} · رقم التعريف: ${esc(m.code)}</div>
 ${!isPastor()?`<div class="sub">خدماتي: ${m.services.length?m.services.map(esc).join('، '):'—'}</div>`:''}</div>
 <button class="primary" id="installBtn">تثبيت التطبيق على الشاشة الرئيسية</button>
 <p class="note" id="installNote"></p>
 <button class="danger" id="logoutBtn">تسجيل خروج</button>`;
}
function bind(cur){
 const b=document.getElementById('backBtn');if(b)b.onclick=back;
 document.querySelectorAll('[data-service]').forEach(el=>el.onclick=()=>nav('service',{name:el.dataset.service}));
 const add=document.getElementById('addMember');if(add)add.onclick=()=>nav('memberForm',{});
 const addSvc=document.getElementById('addToService');if(addSvc)addSvc.onclick=()=>nav('memberForm',{presetService:cur.name});
 document.querySelectorAll('[data-edit]').forEach(el=>el.onclick=()=>nav('memberForm',{id:el.dataset.edit}));
 document.querySelectorAll('[data-del]').forEach(el=>el.onclick=async()=>{if(confirm('حذف هذا العضو؟')){db.members=db.members.filter(x=>x.id!==el.dataset.del);await saveAndReport(el,'تم حذف العضو.');render()}});
 const saveM=document.getElementById('saveMember');
 if(saveM)saveM.onclick=async()=>{
  const name=document.getElementById('mName').value.trim(),code=document.getElementById('mCode').value.trim(),pin=document.getElementById('mPin').value.trim();
  const services=Array.from(document.querySelectorAll('.mSvc:checked')).map(c=>c.value);
  const err=document.getElementById('formErr');
  if(!name||!code||!pin){err.textContent='املأ الاسم ورقم التعريف والرمز.';toast('املأ الاسم ورقم التعريف والرمز.','err');return}
  const dup=db.members.find(x=>x.code===code&&x.id!==cur.id)||(db.pastor&&db.pastor.code===code);
  if(dup){err.textContent='رقم التعريف مستعمل من قبل.';toast('رقم التعريف مستعمل من قبل.','err');return}
  if(cur.id){const x=db.members.find(m=>m.id===cur.id);Object.assign(x,{name:name,code:code,pin:pin,services:services})}
  else db.members.push({id:uid(),name:name,code:code,pin:pin,services:services,joinedAt:null,lastLogin:null,lastSeen:null});
  await saveAndReport(saveM,cur.id?'تم حفظ تعديل العضو.':'تمت إضافة العضو بنجاح.');back();
 };
 const month=document.getElementById('monthInput');
 if(month)month.onchange=async()=>{db.schedule.month=month.value;ensureSchedule();await saveAndReport(null,'تم تغيير شهر المناوبات.');render()};
 document.querySelectorAll('select[data-row]').forEach(sel=>sel.onchange=async()=>{db.schedule.rows[+sel.dataset.row].assignments[sel.dataset.role]=sel.value;await saveAndReport(null,'تم حفظ تعيين المناوبة.');});
 const send=document.getElementById('sendNotif');
 if(send)send.onclick=async()=>{
  const text=document.getElementById('nText').value.trim();
  const nerr=document.getElementById('notifErr');
  if(!text){if(nerr)nerr.textContent='اكتب نص الإشعار أولًا.';toast('اكتب نص الإشعار أولًا.','err');return}
  db.notifications.push({id:uid(),target:document.getElementById('nTarget').value,text:text,at:new Date().toISOString()});
  await saveAndReport(send,'تم إرسال الإشعار بنجاح.');render();
 };
 document.querySelectorAll('[data-del-notif]').forEach(el=>el.onclick=async()=>{if(confirm('حذف هذا الإشعار؟')){db.notifications=db.notifications.filter(n=>n.id!==el.dataset.delNotif);await saveAndReport(el,'تم حذف الإشعار.');render()}});
 const inst=document.getElementById('installBtn');
 if(inst)inst.onclick=async()=>{
  if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null}
  else document.getElementById('installNote').textContent='من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
 };
 const out=document.getElementById('logoutBtn');
 if(out)out.onclick=async()=>{const m=me();if(m){m.lastSeen=new Date(Date.now()-61000).toISOString();await save()}db.session=null;try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}stack=[{screen:'home'}];render()};
}
async function syncFromRemote(force){
 if(pushPending||dirty){if(dirty&&!pushPending)pushRemote();if(!force)return}
 const remote=await pullRemote();
 if(remote&&remote.pastor!==undefined){
  if(dirty||pushPending)return;
  if((remote._rev||0)<(db._rev||0)){pushRemote();return}
  const session=db.session;
  db=Object.assign(seed(),remote);db.session=session;
  try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}
  render(true);
 }
}
let heartbeatBusy=false;
async function heartbeat(){
 // نبضة حضور كل 20 ثانية: نجلب أحدث نسخة أولًا وندمجها حتى لا نمسح تعديلات غيرنا،
 // ثم نحدّث lastSeen الخاص بنا فقط وندفع. إن كان هناك حفظ جارٍ نتخطى هذه الدورة.
 if(!db.session||heartbeatBusy||pushPending||dirty)return;
 heartbeatBusy=true;
 try{
  const remote=await pullRemote();
  if(!remote||remote.pastor===undefined)return;
  if((remote._rev||0)>=(db._rev||0)){
   const session=db.session;
   db=Object.assign(seed(),remote);db.session=session;
  }
  const m=me();if(!m)return;
  m.lastSeen=new Date().toISOString();
  try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}
  await save();
 }catch(e){/* الحضور غير حرج: تُعاد المحاولة في النبضة التالية */}
 finally{heartbeatBusy=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)heartbeat()});
render();
syncFromRemote();
setInterval(()=>{const cur=stack[stack.length-1];if(cur.screen!=='memberForm')syncFromRemote()},15000);
setInterval(heartbeat,20000);
