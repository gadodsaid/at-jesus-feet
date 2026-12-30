// @ts-nocheck
// Supabase Edge Function: church-data-gateway — الوسيط الموحّد الوحيد
// =====================================================================
// نسخة واحدة حرفيًا في التطبيقات الستة، وتُنشر مرة واحدة فقط بهذا الاسم
// على مشروع Supabase نفسه:
//   supabase functions deploy church-data-gateway
// SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY يوفّرهما Supabase تلقائيًا
// للدالة؛ لا يوضع أي سر في هذا الملف ولا في العميل.
//
// العملاء الذين يخدمهم هذا الوسيط (كلهم على جدول app_state نفسه):
//   - «عند قدمي يسوع» مفردًا (هاتف/لابتوب): صف at-jesus-feet.
//   - «عند قدمي يسوع للكنائس» (هاتف/لابتوب): سجل
//     at-jesus-feet-churches-registry وصفوف ajf-church-<id>.
//   - «أمانة السر للكنائس»: سجل amanat-churches-registry وصفوف
//     amanat-church-<id>.
//   - «أمين الصندوق للكنائس»: سجل fund-churches-registry وصفوف
//     fund-church-<id>.
// العميل لا يقرأ ولا يكتب هذه الصفوف بمفتاح anon مباشرة؛ كل طلب POST
// إلى هذا الوسيط، وهو وحده بمفتاح service_role يصل إلى الجدول بعد
// التحقق خادميًا من اعتماد (code + pin) مقابل pinHash+pinSalt داخل
// بيانات الصف المطلوب نفسه (SHA-256 لـ pinSalt + ':' + pin). الرمز
// الواضح القديم يُقبل للتحقق مرة للترحيل فقط ثم يُجزَّأ ويُحذف، وتُرفض
// أي كتابة تحمل pin واضحًا في أي مستوى.
//
// البروتوكول: POST {action, rowId?, code?, pin?, name?, role?, slug?,
//   churchCode?, pastorCode?, churchId?, meta?, data?}
//   meta            وصفية غير حساسة قبل الدخول (سجل «عند قدمي يسوع
//                   للكنائس» افتراضيًا): founderExists وmeta الكنيسة
//                   بالرابط/رمز الكنيسة/رقم الراعي، بلا رقم تعريف
//                   صاحبها وبلا رمز أو تجزئة وبلا بيانات كنيسة.
//   link-meta       وصفية الرابط الخاص (سجل الصندوق افتراضيًا، أو
//                   rowId سجل صريح) بالرابط/رمز الكنيسة/معرّفها.
//   locate          تحقق خادمي من اعتماد المستقبِل في سجل الصندوق،
//                   والجواب وصفية كنيسته فقط لا بياناتها.
//   registry-read   سجل المؤسس للمؤسس وحده. بلا اعتماد وبلا مؤسس بعد
//                   يعيد {setup:true} (فحص إنشاء المؤسس في الصندوق).
//   registry-write  كتابة السجل للمؤسس وحده، أو إنشاء المؤسس أول مرة
//                   باعتماد ذاتي متسق وبلا كنائس. قواعد كل سجل محفوظة:
//                   سجل «عند قدمي يسوع» بلا تجزئة رمز راعٍ فيه أبدًا؛
//                   سجل أمانة السر لا يضيف كنيسة من هنا (الإنشاء عبر
//                   create وحده) وهوية أمين السر وتجزئته محفوظة من
//                   الخادم وحذف كنيسة منه يحذف صف بياناتها؛ سجل
//                   الصندوق رمز المستقبِل فيه لا يُعاد ضبطه بعد التسليم.
//   create          إنشاء صف غير موجود فقط: سجل مؤسس أول مرة، أو صف
//                   كنيسة باعتماد المؤسس (وفي الصندوق باعتماد
//                   المستقبِل المطابق للسجل أيضًا عند أول دخوله، وفي
//                   أمانة السر مع meta فيُنشأ مدخل السجل والصف معًا)،
//                   أو صف «عند قدمي يسوع» المفرد باعتماد راعيه داخل
//                   البيانات نفسها. لا كتابة فوق صف موجود أبدًا.
//   read / write    صف كنيسة واحدة باعتماد صاحبها/أعضائها داخل الصف
//                   نفسه وحده، وبعد التحقق أن الكنيسة في سجلها
//                   ومفعّلة؛ إيقاف الكنيسة يمنع الدخول والكتابة.
//                   أمانة السر تقرأ أيضًا بـ rowId فارغ (بحث برقم
//                   التعريف) أو 'slug:<linkSlug>' مع الاسم. اعتماد
//                   المؤسس مرفوض صراحة هنا فلا يدخل بيانات أي كنيسة
//                   بعد تسليمها، واعتماد كنيسة أخرى مرفوض لأن التحقق
//                   داخل الصف المطلوب نفسه (عزل الكنائس).
//   backup-export   للمؤسس وحده: السجل وبيانات الكنائس كاملة إلى
//                   جهاز المؤسس لتشفيرها محليًا AES-GCM؛ لا تُعرض
//                   بالواجهة. استثناء طوارئ مقصود بطلب المستخدم عن
//                   عزل المؤسس اليومي، والملف مع كلمة سره مفتاح كامل.
//   restore         استعادة نسخة احتياطية بعد فك تشفيرها على جهاز
//                   المؤسس: صفًا صفًا («عند قدمي يسوع للكنائس») أو
//                   دفعة واحدة {registry, churches} (أمانة السر
//                   والصندوق)، بتحقق المؤسس الحالي، وإن غاب السجل
//                   الحالي (كارثة) بتحقق مقابل تجزئة المؤسس داخل
//                   النسخة نفسها. تحقق بنيوي كامل قبل أي كتابة في
//                   الاستعادة الدفعية، مع تقرير صفًا صفًا. صف
//                   «عند قدمي يسوع» المفرد يستعيده راعيه وحده، أو
//                   يُنشأ بالاستعادة إن كان غائبًا.
// رفض المؤسس: اعتماد مؤسس سجل الكنيسة مرفوض من قراءة/كتابة صفها
// الموجود، ولا يستثنى إلا create لصف غائب واستعادة النسخة الاحتياطية
// للمؤسس وحده كما أعلاه. وفي الصف المفرد يُرفض اعتماد مؤسس أي سجل.
// حدود صادقة: مالك مشروع Supabase يقدر تقنيًا الوصول من لوحة التحكم؛
// وصلاحيات داخل الكنيسة الواحدة تبقى بواجهة التطبيق إلا ما يضبطه
// الوسيط هنا (هوية صاحب الصف وتجزئته وحسابات غيره). حدّ المحاولات
// الفاشلة ذاكرة مؤقتة داخل نسخة الدالة مع إبطاء عند فشل الاعتماد،
// ليس حدًا خادميًا دائمًا، فرمز طويل مهم.
// ترتيب النشر الإلزامي: هذا الوسيط أولًا، ثم التطبيقات الستة
// وتجربتها وأخذ نسخة احتياطية، ثم supabase/security-lockdown.sql
// أخيرًا. انظر تعليق ملف SQL نفسه.
// كُتب بلا صيغ TypeScript خاصة حتى يُفحص بمحاكاة Node كما هو.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const REGISTRY_BY_PREFIX = {
  ajf: "at-jesus-feet-churches-registry",
  amanat: "amanat-churches-registry",
  fund: "fund-churches-registry",
};
const PREFIX_BY_REGISTRY = {
  "at-jesus-feet-churches-registry": "ajf",
  "amanat-churches-registry": "amanat",
  "fund-churches-registry": "fund",
};
const PRIMARY_KEY = { ajf: "pastor", amanat: "secretary", fund: "owner", single: "pastor" };

function churchRowInfo(rowId) {
  const m = String(rowId || "").match(/^(ajf|amanat|fund)-church-([A-Za-z0-9_-]+)$/);
  if (m) return { prefix: m[1], churchId: m[2], registryRow: REGISTRY_BY_PREFIX[m[1]] };
  if (rowId === "at-jesus-feet") return { prefix: "single", churchId: null, registryRow: null };
  return null;
}
function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({}, cors, { "Content-Type": "application/json" }),
  });
}
// كل فشل يحمل reason بلغة العميل صاحب الصف، وerror مرادفًا بلغة
// عميل «عند قدمي يسوع» المفرد الذي يقرأ حقل error وحده.
function errorAlias(reason) {
  if (reason === "bad-credentials" || reason === "invalid-credentials") return "unauthorized";
  if (/not-found$/.test(reason) || reason === "no-founder") return "not-found";
  if (/^founder-/.test(reason)) return "founder-forbidden";
  if (reason === "row-exists" || reason === "already-exists" || reason === "exists") return "already-exists";
  if (/^plain-pin/.test(reason)) return "plain-pin-forbidden";
  return reason;
}
function fail(reason, status, detail) {
  const body = { ok: false, reason: reason, error: errorAlias(reason) };
  if (detail) body.detail = detail;
  return json(body, status || 400);
}
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

// حدّ محاولات فاشلة بسيط داخل نسخة الدالة الحالية (ذاكرة مؤقتة).
const failures = new Map();
function rateLimited(key) {
  const f = failures.get(key);
  return !!(f && f.count >= 30 && Date.now() < f.until);
}
function noteFailure(key) {
  const now = Date.now();
  const f = failures.get(key);
  if (!f || now >= f.until) failures.set(key, { count: 1, until: now + 10 * 60 * 1000 });
  else f.count += 1;
}
function clearFailures(key) { failures.delete(key); }

function hex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return hex(new Uint8Array(buf));
}
function randomSalt() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return hex(a);
}
function safeEqual(a, b) {
  a = String(a || ""); b = String(b || "");
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
// true إن طابق الرمز التجزئة، و"legacy" إن طابق رمزًا واضحًا قديمًا
// (للترحيل فقط)، وfalse غير ذلك. لا يتحقق من code؛ يفعله المنادي.
async function verifyHolder(holder, pin) {
  if (!holder || typeof holder !== "object" || !pin) return false;
  if (holder.pinHash && holder.pinSalt) {
    return safeEqual(await sha256Hex(String(holder.pinSalt) + ":" + pin), String(holder.pinHash));
  }
  if (typeof holder.pin === "string" && holder.pin) {
    return safeEqual(holder.pin, pin) ? "legacy" : false;
  }
  return false;
}
async function holderMatches(holder, code, pin) {
  if (!holder || typeof holder !== "object" || !code || !pin) return false;
  if (String(holder.code || "") !== String(code)) return false;
  return verifyHolder(holder, pin);
}
async function migrateHolder(holder, knownPin) {
  if (!holder || typeof holder !== "object") return false;
  let changed = false;
  const plain = typeof holder.pin === "string" && holder.pin ? holder.pin : knownPin;
  if (plain && !(holder.pinHash && holder.pinSalt)) {
    holder.pinSalt = randomSalt();
    holder.pinHash = await sha256Hex(holder.pinSalt + ":" + plain);
    changed = true;
  }
  if ("pin" in holder) { delete holder.pin; changed = true; }
  return changed;
}
function hasPlainPin(value, depth) {
  if (!value || typeof value !== "object" || (depth || 0) > 14) return false;
  for (const k of Object.keys(value)) {
    const v = value[k];
    if (k === "pin" && v !== null && v !== undefined && String(v) !== "") return true;
    if (v && typeof v === "object" && hasPlainPin(v, (depth || 0) + 1)) return true;
  }
  return false;
}
// ترحيل عميق لرموز واضحة قديمة (نسخ أمانة السر الاحتياطية القديمة):
// صاحب code يُجزَّأ رمزه، وأي pin آخر يُحذف؛ لا يُحفظ واضح أبدًا.
async function deepMigratePlainPins(node, seen) {
  if (!node || typeof node !== "object") return node;
  const s = seen || new Set();
  if (s.has(node)) return node;
  s.add(node);
  if (Array.isArray(node)) {
    for (const x of node) await deepMigratePlainPins(x, s);
    return node;
  }
  if ("pin" in node) {
    if ("code" in node) await migrateHolder(node);
    else delete node.pin;
  }
  for (const k of Object.keys(node)) await deepMigratePlainPins(node[k], s);
  return node;
}
function normalizeName(v) {
  return String(v || "").trim()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}
function holdersOf(data, prefix) {
  const out = [];
  if (!data || typeof data !== "object") return out;
  const pk = PRIMARY_KEY[prefix] || "pastor";
  if (data[pk] && typeof data[pk] === "object" && data[pk].code) {
    out.push({ kind: prefix === "fund" ? "primary" : pk, key: pk, holder: data[pk], primary: true });
  }
  const listKey = prefix === "fund" ? "accounts" : (prefix === "amanat" ? null : "members");
  if (listKey && Array.isArray(data[listKey])) {
    for (const h of data[listKey]) {
      if (h && typeof h === "object" && h.code) {
        out.push({ kind: prefix === "fund" ? "accounts" : "member", key: listKey, holder: h, primary: false });
      }
    }
  }
  return out;
}
async function migrateDataHolders(data, prefix) {
  let changed = false;
  for (const h of holdersOf(data, prefix)) {
    if (await migrateHolder(h.holder)) changed = true;
  }
  return changed;
}
function entryCode(e) {
  return e ? String(e.code || e.pastorCode || e.secretaryCode || e.receiverCode || "") : "";
}
function entryName(e) {
  return e ? String(e.pastorName || e.recipientName || e.secretaryName || e.receiverName || "") : "";
}
// وصفية عامة قبل الدخول: لا رقم تعريف صاحب الكنيسة، لا رمز ولا تجزئة.
function publicMeta(e) {
  if (!e) return null;
  return {
    id: e.id, churchName: e.churchName || "", country: e.country || "",
    city: e.city || "", pastorName: entryName(e), recipientName: entryName(e),
    churchCode: e.churchCode || "", linkSlug: e.linkSlug || "",
    active: e.active !== false, createdAt: e.createdAt || null,
  };
}
// وصفية بعد تحقق صاحب الكنيسة نفسه (أمانة السر): مع رقم تعريفه هو.
function authMeta(e) {
  const m = publicMeta(e);
  if (m) m.code = entryCode(e);
  return m;
}
function cleanRegistry(reg) {
  const out = reg && typeof reg === "object" ? reg : {};
  if (!out.founder || typeof out.founder !== "object") out.founder = null;
  if (!Array.isArray(out.churches)) out.churches = [];
  if (!Array.isArray(out.deletedChurches)) out.deletedChurches = [];
  return out;
}
function plainPinReason(prefix) {
  if (prefix === "amanat") return "plain-pin";
  if (prefix === "fund") return "plain-pin-or-bad-data";
  if (prefix === "single") return "plain-pin-forbidden";
  return "invalid-data";
}
function badCredReason(prefix) {
  return prefix === "amanat" ? "invalid-credentials" : "bad-credentials";
}
function founderReason(prefix) {
  if (prefix === "amanat") return "founder-not-allowed";
  if (prefix === "ajf") return "founder-isolated";
  return "founder-forbidden";
}
function existsReason(prefix) {
  if (prefix === "amanat" || prefix === "single") return "already-exists";
  if (prefix === "fund") return "exists";
  return "row-exists";
}
function registryMissingReason(prefix) {
  return prefix === "amanat" ? "no-founder" : "registry-not-found";
}

export async function handleGateway(req, deps) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method", 405, "طريقة غير مدعومة.");
  const env = deps && deps.env ? deps.env : null;
  const supabaseUrl = (deps && deps.supabaseUrl) || (env ? env("SUPABASE_URL") : "") || "";
  const serviceKey = (deps && deps.serviceKey) || (env ? env("SUPABASE_SERVICE_ROLE_KEY") : "") || "";
  const doFetch = (deps && deps.fetch) || fetch;
  if (!supabaseUrl || !serviceKey) {
    return fail("gateway-not-configured", 503, "وسيط بيانات الكنائس غير مهيأ على الخادم بعد.");
  }
  let payload;
  try { payload = await req.json(); } catch (_) { return fail("bad-json", 400, "طلب غير صالح."); }
  const action = String(payload.action || "");
  const rowId = String(payload.rowId || "");
  const code = String(payload.code || "").trim();
  const pin = String(payload.pin || "").trim();
  const name = String(payload.name || "").trim();
  const role = String(payload.role || "");
  const data = payload.data;
  const ACTIONS = ["meta", "link-meta", "locate", "registry-read", "registry-write",
    "create", "read", "write", "backup-export", "restore"];
  if (!ACTIONS.includes(action)) return fail("unknown-action", 400, "إجراء غير معروف عند وسيط بيانات الكنائس.");

  const sbHeaders = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
  };
  const rowCache = new Map();
  async function getRow(id) {
    if (rowCache.has(id)) return clone(rowCache.get(id));
    const r = await doFetch(supabaseUrl + "/rest/v1/app_state?id=eq." +
      encodeURIComponent(id) + "&select=data", { headers: sbHeaders });
    if (!r.ok) throw new Error("db-read HTTP " + r.status);
    const rows = await r.json().catch(() => []);
    const d = rows && rows.length ? rows[0].data : null;
    rowCache.set(id, clone(d));
    return clone(d);
  }
  async function putRow(id, value) {
    const clean = clone(value);
    if (clean && typeof clean === "object") delete clean.session;
    const r = await doFetch(supabaseUrl + "/rest/v1/app_state", {
      method: "POST",
      headers: Object.assign({}, sbHeaders, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({ id: id, data: clean, updated_at: new Date().toISOString() }),
    });
    if (r.ok) rowCache.set(id, clone(clean));
    return r.ok;
  }
  async function deleteRow(id) {
    const r = await doFetch(supabaseUrl + "/rest/v1/app_state?id=eq." +
      encodeURIComponent(id), { method: "DELETE", headers: sbHeaders });
    if (r.ok) rowCache.set(id, null);
    return r.ok;
  }

  const rateKey = (rowId || action) + "|" + code;
  const credExempt = action === "meta" || action === "link-meta" ||
    (action === "registry-read" && !code && !pin);
  if (!credExempt && rateLimited(rateKey)) {
    return fail("rate-limited", 429, "محاولات كثيرة فاشلة؛ انتظر قليلًا وحاول مجددًا.");
  }
  async function authFail(reason, status, detail) {
    noteFailure(rateKey);
    await sleep(350); // إبطاء تخمين الرموز القصيرة
    return fail(reason, status || 403, detail);
  }

  async function loadRegistry(prefix) {
    const raw = await getRow(REGISTRY_BY_PREFIX[prefix]);
    return raw && typeof raw === "object" ? cleanRegistry(raw) : null;
  }
  function hasFounder(registry) {
    return !!(registry && registry.founder && registry.founder.code);
  }
  // تحقق المؤسس مقابل سجله؛ الرمز الواضح القديم يُرحَّل ويُحفظ مجزّأ.
  async function founderAuth(prefix, registry) {
    if (!hasFounder(registry)) return false;
    const v = await holderMatches(registry.founder, code, pin);
    if (!v) return false;
    if (await migrateHolder(registry.founder, pin)) {
      await putRow(REGISTRY_BY_PREFIX[prefix], registry);
    }
    return true;
  }
  async function isAnyFounder() {
    for (const prefix of Object.keys(REGISTRY_BY_PREFIX)) {
      const registry = await loadRegistry(prefix);
      if (hasFounder(registry) && await holderMatches(registry.founder, code, pin)) return true;
    }
    return false;
  }
  function findEntry(registry, churchId) {
    if (!registry) return null;
    return (registry.churches || []).find((c) => c && String(c.id) === String(churchId)) || null;
  }
  // سلامة سجل مرسل: مؤسس مجزّأ، مدخلات فريدة، وقواعد كل تطبيق.
  function validateRegistryShape(prefix, reg) {
    if (!reg || typeof reg !== "object") return "بيانات السجل غير صالحة.";
    if (!reg.founder || !reg.founder.code || !reg.founder.pinHash || !reg.founder.pinSalt) {
      return "حساب المؤسس في السجل بلا تجزئة رمز صالحة.";
    }
    if (!Array.isArray(reg.churches)) return "قائمة الكنائس في السجل غير صالحة.";
    const ids = new Set(), codes = new Set(), slugs = new Set();
    for (const c of reg.churches) {
      if (!c || !c.id || !entryCode(c)) return "مدخل كنيسة ناقص في السجل.";
      if (prefix === "ajf" && (c.pinHash || c.pinSalt)) {
        return "لا تُحفظ تجزئة رمز الراعي في سجل المؤسس؛ مكانها صف الكنيسة وحده.";
      }
      if (prefix !== "ajf" && (!c.pinHash || !c.pinSalt)) {
        return "مدخل كنيسة في السجل بلا تجزئة رمز صالحة.";
      }
      if (ids.has(String(c.id)) || codes.has(entryCode(c))) {
        return "معرّف كنيسة أو رقم تعريف مكرر في السجل.";
      }
      ids.add(String(c.id)); codes.add(entryCode(c));
      const slug = String(c.linkSlug || "");
      if (slug) {
        if (slugs.has(slug)) return "رابط كنيسة مكرر في السجل.";
        slugs.add(slug);
      }
    }
    return "";
  }
  function validateChurchShape(prefix, churchData) {
    if (!churchData || typeof churchData !== "object") return "بيانات الكنيسة غير صالحة.";
    const pk = PRIMARY_KEY[prefix];
    const primary = churchData[pk];
    if (!primary || !primary.code || !primary.pinHash || !primary.pinSalt) {
      return "بيانات الكنيسة بلا صاحب بتجزئة رمز صالحة.";
    }
    return "";
  }

  try {
    /* ---------- وصفية قبل الدخول / تحديد كنيسة المستقبِل ---------- */
    if (action === "meta" || action === "link-meta" || action === "locate") {
      const prefix = PREFIX_BY_REGISTRY[rowId] ||
        (action === "meta" ? "ajf" : "fund");
      const registry = await loadRegistry(prefix);
      const churches = registry ? registry.churches || [] : [];
      if (action === "locate") {
        if (!code || !pin) return authFail("bad-credentials", 403, "رقم التعريف أو الرمز غير صحيح.");
        for (const entry of churches) {
          if (entryCode(entry) !== code) continue;
          if (name && normalizeName(name) !== normalizeName(entryName(entry))) continue;
          const v = await verifyHolder(entry, pin);
          if (v) {
            if (v === "legacy" && await migrateHolder(entry, pin)) {
              await putRow(REGISTRY_BY_PREFIX[prefix], registry);
            }
            clearFailures(rateKey);
            return json({ ok: true, founderExists: hasFounder(registry), meta: publicMeta(entry) });
          }
        }
        return authFail("bad-credentials", 403, "رقم التعريف أو الرمز أو الاسم غير صحيح.");
      }
      const slug = String(payload.slug || "").trim().toLowerCase();
      const churchCode = String(payload.churchCode || "").trim().toUpperCase();
      const pastorCode = String(payload.pastorCode || "").trim();
      const churchId = String(payload.churchId || "").trim();
      let found = null;
      if (slug) found = churches.find((c) => String(c.linkSlug || "").toLowerCase() === slug) || null;
      else if (churchCode) found = churches.find((c) => String(c.churchCode || "").toUpperCase() === churchCode) || null;
      else if (pastorCode) found = churches.find((c) => entryCode(c) === pastorCode) || null;
      else if (churchId) found = churches.find((c) => String(c.id) === churchId) || null;
      if (action === "link-meta" && !found) {
        return fail("not-found", 404, "رابط الكنيسة غير موجود.");
      }
      return json({
        ok: true,
        founderExists: hasFounder(registry),
        meta: found ? publicMeta(found) : null,
      });
    }

    /* ---------- سجل المؤسس: قراءة ---------- */
    if (action === "registry-read") {
      const prefix = PREFIX_BY_REGISTRY[rowId];
      if (!prefix) return fail("bad-row", 400, "صف سجل غير صالح.");
      const registry = await loadRegistry(prefix);
      if (!hasFounder(registry)) {
        if (!code && !pin) return json({ ok: true, setup: true, founderExists: false, data: null });
        if (prefix === "fund") return json({ ok: true, setup: true, founderExists: false, data: null });
        return fail(registryMissingReason(prefix), 404, "لا سجل مؤسس بعد.");
      }
      if (!code || !pin || !(await founderAuth(prefix, registry))) {
        return authFail(badCredReason(prefix), 403, "رقم تعريف المؤسس أو رمزه غير صحيح.");
      }
      clearFailures(rateKey);
      return json({ ok: true, founderExists: true, data: registry });
    }

    /* ---------- سجل المؤسس: كتابة / إنشاء المؤسس أول مرة ---------- */
    if (action === "registry-write") {
      const prefix = PREFIX_BY_REGISTRY[rowId];
      if (!prefix) return fail("bad-row", 400, "صف سجل غير صالح.");
      if (!data || typeof data !== "object") return fail("bad-request", 400, "بيانات السجل غير صالحة.");
      if (hasPlainPin(data)) {
        return fail(plainPinReason(prefix), 400, "لا يُقبل رمز واضح في السجل؛ التجزئة وحدها تُحفظ.");
      }
      const registry = await loadRegistry(prefix);
      if (!hasFounder(registry)) {
        // إنشاء حساب المؤسس أول مرة: اعتماد ذاتي متسق، بلا كنائس مزروعة.
        const problem = validateRegistryShape(prefix, data);
        if (problem) return fail(prefix === "ajf" ? "invalid-data" : "bad-request", 400, problem);
        if (data.churches.length) {
          return fail(prefix === "ajf" ? "invalid-data" : "bad-request", 400, "سجل المؤسس الأول يبدأ بلا كنائس.");
        }
        if (!(await holderMatches(data.founder, code, pin))) {
          return authFail(badCredReason(prefix), 403, "اعتماد المؤسس لا يطابق السجل الجديد.");
        }
        const next = cleanRegistry(clone(data));
        if (!(await putRow(rowId, next))) return fail("db-write", 502, "تعذّر إنشاء سجل المؤسس.");
        clearFailures(rateKey);
        return json({ ok: true, data: next });
      }
      if (!code || !pin || !(await founderAuth(prefix, registry))) {
        return authFail(badCredReason(prefix), 403, "رقم تعريف المؤسس أو رمزه غير صحيح.");
      }
      const next = cleanRegistry(clone(data));
      if (!next.founder || String(next.founder.code || "") !== String(registry.founder.code)) {
        return fail(prefix === "ajf" ? "invalid-data" : "founder-code-immutable", 400,
          "رقم تعريف المؤسس لا يُغيَّر من هنا.");
      }
      const problem = validateRegistryShape(prefix, next);
      if (problem) return fail(prefix === "ajf" ? "invalid-data" : "bad-request", 400, problem);
      const currentById = new Map((registry.churches || []).map((c) => [String(c.id), c]));
      let deletedRows = [];
      if (prefix === "amanat") {
        for (const c of next.churches) {
          const cur = currentById.get(String(c.id));
          if (!cur) {
            return fail("use-create", 400, "إنشاء كنيسة جديدة يكون من إجراء الإنشاء وحده.");
          }
          // هوية أمين السر وتجزئة رمزه لا تُعدَّل من المؤسس بعد التسليم.
          c.code = cur.code;
          c.recipientName = cur.recipientName;
          c.pinHash = cur.pinHash;
          c.pinSalt = cur.pinSalt;
          c.createdAt = cur.createdAt || null;
          delete c.pin;
          c.churchName = String(c.churchName || cur.churchName || "");
          c.country = String(c.country || "");
          c.city = String(c.city || "");
          c.linkSlug = String(c.linkSlug || cur.linkSlug || "");
          c.active = c.active !== false;
        }
        const slugCheck = validateRegistryShape(prefix, next);
        if (slugCheck) return fail("slug-taken", 409, slugCheck);
      }
      if (prefix === "fund") {
        for (const c of next.churches) {
          const cur = currentById.get(String(c.id));
          if (!cur) {
            if (entryCode(c) === String(registry.founder.code)) {
              return fail("code-is-founder", 400, "رقم تعريف المستقبِل لا يكون رقم المؤسس نفسه.");
            }
            continue;
          }
          // رمز المستقبِل لا يُعاد ضبطه بعد التسليم: رقمه وتجزئته ثابتة.
          if (entryCode(c) !== entryCode(cur)) {
            return fail("receiver-code-immutable", 403, "رقم تعريف المستقبِل لا يُغيَّر بعد التسليم.");
          }
          if (cur.pinHash && cur.pinSalt) {
            if (c.pinHash !== cur.pinHash || c.pinSalt !== cur.pinSalt) {
              return fail("receiver-pin-immutable", 403, "رمز المستقبِل لا يُعاد ضبطه بعد التسليم.");
            }
          } else if (typeof cur.pin === "string" && cur.pin) {
            if (!(await verifyHolder(c, cur.pin))) {
              return fail("receiver-pin-immutable", 403, "رمز المستقبِل لا يُعاد ضبطه بعد التسليم.");
            }
          }
        }
      }
      if (!(await putRow(rowId, next))) return fail("db-write", 502, "تعذّرت كتابة السجل.");
      if (prefix === "amanat") {
        // حذف كنيسة من سجل أمانة السر يحذف صف بياناتها نهائيًا.
        const removed = (registry.churches || [])
          .filter((c) => !next.churches.some((n) => String(n.id) === String(c.id)));
        for (const c of removed) {
          const id = "amanat-church-" + c.id;
          if (await deleteRow(id)) deletedRows.push(id);
        }
      }
      clearFailures(rateKey);
      const out = { ok: true, data: next };
      if (prefix === "amanat") out.deletedRows = deletedRows;
      return json(out);
    }

    /* ---------- إنشاء صف غير موجود ---------- */
    if (action === "create") {
      const registryPrefix = PREFIX_BY_REGISTRY[rowId];
      if (registryPrefix) {
        const registry = await loadRegistry(registryPrefix);
        if (hasFounder(registry)) {
          return fail(existsReason(registryPrefix), 409, "سجل المؤسس موجود من قبل.");
        }
        if (!data || typeof data !== "object" || hasPlainPin(data)) {
          return fail(plainPinReason(registryPrefix), 400, "بيانات سجل المؤسس غير صالحة أو فيها رمز واضح.");
        }
        const problem = validateRegistryShape(registryPrefix, data);
        if (problem) return fail(registryPrefix === "ajf" ? "invalid-data" : "bad-request", 400, problem);
        if (data.churches.length) {
          return fail(registryPrefix === "ajf" ? "invalid-data" : "bad-request", 400, "سجل المؤسس الأول يبدأ بلا كنائس.");
        }
        if (!(await holderMatches(data.founder, code, pin))) {
          return authFail(badCredReason(registryPrefix), 403, "اعتماد المؤسس لا يطابق السجل الجديد.");
        }
        const next = {
          founder: clone(data.founder), churches: [],
          deletedChurches: Array.isArray(data.deletedChurches) ? clone(data.deletedChurches) : [],
        };
        if (!(await putRow(rowId, next))) return fail("db-write", 502, "تعذّر إنشاء سجل المؤسس.");
        clearFailures(rateKey);
        return json({ ok: true, created: true, data: next });
      }
      const info = churchRowInfo(rowId);
      if (!info) return fail("bad-row", 400, "صف إنشاء غير صالح.");
      if (!data || typeof data !== "object") return fail("bad-request", 400, "بيانات الإنشاء غير صالحة.");
      if (hasPlainPin(data) || hasPlainPin(payload.meta || {})) {
        return fail(plainPinReason(info.prefix), 400, "لا يُقبل رمز واضح في بيانات الإنشاء؛ التجزئة وحدها تُحفظ.");
      }
      const existing = await getRow(rowId);
      if (info.prefix === "single") {
        const effectivelyCreated = existing && holdersOf(existing, "single").length > 0;
        if (effectivelyCreated) return fail("already-exists", 409, "يوجد حساب راعٍ من قبل.");
        const problem = validateChurchShape("single", data);
        if (problem) return fail("bad-request", 400, problem);
        const selfMatches = await holderMatches(data.pastor, code, pin);
        if (selfMatches && await isAnyFounder()) {
          return fail("code-is-founder", 400, "اعتماد الراعي لا يكون اعتماد المؤسس نفسه.");
        }
        if (!selfMatches && !(await isAnyFounder())) {
          return authFail("unauthorized", 401, "اعتماد الإنشاء لا يطابق راعي الصف الجديد.");
        }
        if (!(await putRow(rowId, data))) return fail("db-write", 502, "تعذّر إنشاء الصف.");
        clearFailures(rateKey);
        return json({ ok: true, created: true, data: clone(data) });
      }
      const prefix = info.prefix;
      const registry = await loadRegistry(prefix);
      if (prefix === "amanat") {
        if (!hasFounder(registry)) return fail("no-founder", 404, "لا سجل مؤسس بعد.");
        if (!(await founderAuth(prefix, registry))) {
          return authFail("invalid-credentials", 403, "إنشاء صف كنيسة للمؤسس وحده.");
        }
        const meta = payload.meta || {};
        const secretary = data.secretary;
        if (String(meta.id || "") !== info.churchId || !meta.churchName || !meta.recipientName ||
            !meta.code || !meta.linkSlug || !secretary ||
            String(secretary.code || "") !== String(meta.code) ||
            !secretary.pinHash || !secretary.pinSalt) {
          return fail("bad-request", 400, "بيانات إنشاء الكنيسة أو أمين سرها ناقصة.");
        }
        if (String(meta.code) === String(registry.founder.code)) {
          return fail("code-is-founder", 400, "رقم تعريف أمين السر لا يكون رقم المؤسس نفسه.");
        }
        if (registry.churches.some((c) => String(c.id) === info.churchId || entryCode(c) === String(meta.code))) {
          return fail("already-exists", 409, "هذه الكنيسة أو رقم تعريف أمين سرها موجود من قبل.");
        }
        if (registry.churches.some((c) => c.linkSlug === meta.linkSlug)) {
          return fail("slug-taken", 409, "رابط الكنيسة مستعمل لكنيسة أخرى.");
        }
        if (existing !== null && existing !== undefined) {
          return fail("founder-not-allowed", 403,
            "صف هذه الكنيسة موجود، وبيانات الكنائس مغلقة على المؤسس بعد إنشائها.");
        }
        const now = new Date().toISOString();
        const entry = {
          id: info.churchId, churchName: String(meta.churchName),
          country: String(meta.country || ""), city: String(meta.city || ""),
          recipientName: String(meta.recipientName), code: String(meta.code),
          pinHash: secretary.pinHash, pinSalt: secretary.pinSalt,
          linkSlug: String(meta.linkSlug), active: true,
          createdAt: meta.createdAt || now, _u: now,
        };
        const initial = clone(data);
        delete initial.session;
        initial.settings = {
          churchName: entry.churchName, country: entry.country, city: entry.city, _u: now,
        };
        initial.secretary = {
          name: entry.recipientName, code: entry.code,
          pinHash: secretary.pinHash, pinSalt: secretary.pinSalt,
          _u: secretary._u || now,
        };
        if (!(await putRow(rowId, initial))) return fail("db-write", 502, "تعذّر إنشاء صف بيانات الكنيسة.");
        registry.churches.push(entry);
        registry.deletedChurches = registry.deletedChurches.filter((t) => String(t.id) !== info.churchId);
        if (!(await putRow(REGISTRY_BY_PREFIX[prefix], registry))) {
          await deleteRow(rowId); // تراجع حتى لا يبقى صف يتيم
          return fail("db-write", 502, "تعذّر حفظ سجل المؤسس؛ أُلغي إنشاء الصف.");
        }
        clearFailures(rateKey);
        return json({ ok: true, created: true, data: registry, meta: authMeta(entry) });
      }
      // ajf / fund: مدخل الكنيسة في السجل أولًا، ثم صفها الغائب.
      if (!hasFounder(registry)) {
        return fail(prefix === "ajf" ? "registry-not-found" : "church-not-found", 404,
          "لا سجل مؤسس بعد.");
      }
      const entry = findEntry(registry, info.churchId);
      if (!entry) {
        return fail(prefix === "ajf" ? "church-not-in-registry" : "church-not-found", 404,
          "الكنيسة ليست في سجل المؤسس بعد.");
      }
      const isFounder = await founderAuth(prefix, registry);
      const isReceiver = prefix === "fund" && entryCode(entry) === code &&
        !!(await verifyHolder(entry, pin));
      if (!isFounder && !isReceiver) {
        return authFail("bad-credentials", 403,
          prefix === "ajf" ? "إنشاء صف كنيسة للمؤسس وحده." : "إنشاء صف الكنيسة للمؤسس أو مستقبِلها وحده.");
      }
      if (existing !== null && existing !== undefined) {
        return fail(existsReason(prefix), 409, "صف بيانات الكنيسة موجود من قبل؛ لا يُكتب فوقه.");
      }
      const problem = validateChurchShape(prefix, prefix === "fund" && !data.owner
        ? Object.assign({}, data, { owner: { code: entryCode(entry), pinHash: entry.pinHash, pinSalt: entry.pinSalt } })
        : data);
      if (problem) return fail(prefix === "ajf" ? "invalid-data" : "plain-pin-or-bad-data", 400, problem);
      const next = clone(data);
      delete next.session;
      if (prefix === "ajf") {
        if (String(next.pastor.code) !== entryCode(entry)) {
          return fail("invalid-data", 400, "رقم تعريف الراعي في الصف لا يطابق سجل المؤسس.");
        }
        // اعتماد الراعي لا يكون اعتماد المؤسس نفسه، وإلا أُغلق عليه بابه.
        if (String(next.pastor.code) === String(registry.founder.code) &&
            await verifyHolder(next.pastor, pin) && isFounder) {
          return fail("code-is-founder", 400, "اعتماد الراعي لا يكون اعتماد المؤسس نفسه.");
        }
      } else {
        if (entry.pin && !(entry.pinHash && entry.pinSalt)) {
          await migrateHolder(entry, isReceiver ? pin : entry.pin);
          await putRow(REGISTRY_BY_PREFIX[prefix], registry);
        }
        // هوية المستقبِل وتجزئة رمزه من السجل حصرًا، لا مما أرسله العميل.
        const now = new Date().toISOString();
        next.owner = Object.assign({}, next.owner || {}, {
          name: entryName(entry), code: entryCode(entry),
          pinHash: entry.pinHash, pinSalt: entry.pinSalt,
          joinedAt: (next.owner && next.owner.joinedAt) || null,
          lastLogin: (next.owner && next.owner.lastLogin) || null,
          _u: now,
        });
        delete next.owner.pin;
        if (next.settings && typeof next.settings === "object") {
          next.settings.churchName = entry.churchName || next.settings.churchName || "";
        }
      }
      if (!(await putRow(rowId, next))) return fail("db-write", 502, "تعذّر إنشاء صف بيانات الكنيسة.");
      clearFailures(rateKey);
      return json({ ok: true, created: true, data: next });
    }

    /* ---------- نسخة احتياطية كاملة: للمؤسس وحده ---------- */
    if (action === "backup-export") {
      const prefix = PREFIX_BY_REGISTRY[rowId] || (!rowId ? "ajf" : null);
      if (!prefix) return fail("bad-row", 400, "النسخة الاحتياطية من صف سجل المؤسس وحده.");
      const registry = await loadRegistry(prefix);
      if (!hasFounder(registry)) {
        return fail(registryMissingReason(prefix), 404, "لا سجل مؤسس بعد.");
      }
      if (!(await founderAuth(prefix, registry))) {
        return authFail(badCredReason(prefix), 403, "النسخة الاحتياطية الكاملة للمؤسس وحده.");
      }
      const ids = [];
      for (const c of registry.churches || []) if (c && c.id) ids.push(String(c.id));
      if (prefix === "ajf") {
        for (const d of registry.deletedChurches || []) {
          if (d && d.id && !ids.includes(String(d.id))) ids.push(String(d.id));
        }
      }
      const churches = [];
      let registryChanged = false;
      for (const id of ids) {
        const churchRowId = prefix + "-church-" + id;
        let rowData = await getRow(churchRowId);
        const entry = findEntry(registry, id);
        if (rowData && typeof rowData === "object") {
          rowData = clone(rowData);
          delete rowData.session;
          const before = JSON.stringify(rowData);
          if (prefix === "amanat") await deepMigratePlainPins(rowData);
          else await migrateDataHolders(rowData, prefix);
          if (JSON.stringify(rowData) !== before) await putRow(churchRowId, rowData);
          // تجزئة صاحب الصف هي المرجع؛ تُزامَن في مدخل السجل إن لزم.
          const primary = rowData[PRIMARY_KEY[prefix]];
          if (entry && primary && primary.pinHash && primary.pinSalt &&
              (entry.pinHash !== primary.pinHash || entry.pinSalt !== primary.pinSalt) &&
              prefix !== "ajf") {
            entry.pinHash = primary.pinHash;
            entry.pinSalt = primary.pinSalt;
            delete entry.pin;
            registryChanged = true;
          }
        } else {
          rowData = null;
        }
        churches.push({
          rowId: churchRowId, churchId: id,
          meta: entry ? authMeta(entry) : null, data: rowData,
        });
      }
      if (registryChanged) await putRow(REGISTRY_BY_PREFIX[prefix], registry);
      clearFailures(rateKey);
      return json({
        ok: true, exportedAt: new Date().toISOString(),
        registry: registry, churches: churches,
        data: { registry: registry, churches: churches },
      });
    }

    /* ---------- استعادة نسخة احتياطية ---------- */
    if (action === "restore") {
      const info = churchRowInfo(rowId);
      const registryPrefix = PREFIX_BY_REGISTRY[rowId];
      if (!info && !registryPrefix) return fail("bad-row", 400, "صف استعادة غير صالح.");
      if (!data || typeof data !== "object") return fail("bad-request", 400, "محتوى الاستعادة غير صالح.");

      // الصف المفرد: راعيه وحده، أو إنشاء بالاستعادة إن كان غائبًا.
      if (info && info.prefix === "single") {
        if (hasPlainPin(data)) return fail("plain-pin-forbidden", 400, "لا يُقبل رمز واضح في الاستعادة.");
        const problem = validateChurchShape("single", data);
        if (problem) return fail("bad-request", 400, problem);
        const current = await getRow(rowId);
        const holders = current ? holdersOf(current, "single") : [];
        if (!holders.length) {
          if (!(await holderMatches(data.pastor, code, pin)) && !(await isAnyFounder())) {
            return authFail("unauthorized", 401, "اعتماد الاستعادة لا يطابق راعي النسخة.");
          }
        } else {
          if (await isAnyFounder()) {
            return fail("founder-forbidden", 403, "المؤسس لا يدخل بيانات الكنيسة بعد إنشائها وتسليمها.");
          }
          const pastor = current.pastor;
          if (!pastor || !(await holderMatches(pastor, code, pin))) {
            return authFail("unauthorized", 401, "استعادة بيانات الكنيسة لراعيها وحده.");
          }
        }
        if (!(await putRow(rowId, data))) return fail("db-write", 502, "تعذّرت كتابة الصف المستعاد.");
        clearFailures(rateKey);
        return json({ ok: true, rowId: rowId });
      }

      // استعادة دفعية {registry, churches}: أمانة السر والصندوق،
      // وتُقبل أيضًا لسجل «عند قدمي يسوع للكنائس» بالشكل نفسه.
      if (registryPrefix && data.registry && Array.isArray(data.churches)) {
        const prefix = registryPrefix;
        const current = await loadRegistry(prefix);
        const backup = clone(data);
        if (prefix === "amanat") await deepMigratePlainPins(backup);
        else if (hasPlainPin(backup)) {
          return fail(plainPinReason(prefix), 400, "لا يُقبل رمز واضح في النسخة الاحتياطية؛ لم يتغيّر شيء.");
        }
        const nextRegistry = cleanRegistry(backup.registry);
        if (!nextRegistry.founder || !nextRegistry.founder.code) {
          return fail("bad-backup", 400, "النسخة الاحتياطية بلا مؤسس. لم يتغيّر شيء.");
        }
        if (hasFounder(current)) {
          if (!(await founderAuth(prefix, current))) {
            return authFail(badCredReason(prefix), 403, "الاستعادة للمؤسس وحده.");
          }
          if (prefix === "fund" &&
              String(nextRegistry.founder.code) !== String(current.founder.code)) {
            return fail("founder-mismatch", 403, "مؤسس النسخة الاحتياطية لا يطابق المؤسس الحالي.");
          }
        } else if (!(await holderMatches(nextRegistry.founder, code, pin))) {
          return authFail(badCredReason(prefix), 403, "اعتماد المؤسس لا يطابق نسخة الملف الاحتياطية.");
        }
        // تحقق بنيوي كامل قبل أي كتابة: ملف تالف يعني رفضًا بلا تغيير.
        const shapeProblem = validateRegistryShape(prefix, nextRegistry);
        if (shapeProblem) return fail("bad-backup", 400, shapeProblem + " لم يتغيّر شيء.");
        const entryById = new Map(nextRegistry.churches.map((c) => [String(c.id), c]));
        const prepared = [];
        for (const item of backup.churches) {
          const itemInfo = churchRowInfo(item && item.rowId);
          const deletedListed = prefix === "ajf" && itemInfo &&
            (nextRegistry.deletedChurches || []).some((d) => String(d.id) === itemInfo.churchId);
          if (!itemInfo || itemInfo.prefix !== prefix ||
              (!entryById.has(itemInfo.churchId) && !deletedListed)) {
            return fail("bad-backup", 400, "صف كنيسة في النسخة لا يطابق سجلها. لم يتغيّر شيء.");
          }
          const entry = entryById.get(itemInfo.churchId) || null;
          let rowData = item.data;
          if (rowData !== null && rowData !== undefined) {
            const pk = PRIMARY_KEY[prefix];
            const primary = rowData[pk];
            if (!primary || (entry && String(primary.code || "") !== entryCode(entry)) ||
                !primary.pinHash || !primary.pinSalt) {
              return fail("bad-backup", 400, "بيانات كنيسة في النسخة لا تطابق صاحبها. لم يتغيّر شيء.");
            }
            rowData = clone(rowData);
            delete rowData.session;
            if (prefix === "amanat" && entry) {
              rowData.settings = {
                churchName: entry.churchName || "", country: entry.country || "",
                city: entry.city || "",
                _u: (rowData.settings && rowData.settings._u) || new Date().toISOString(),
              };
              if (rowData.secretary.name) entry.recipientName = rowData.secretary.name;
            }
            if (prefix !== "ajf" && entry) {
              // تجزئة صاحب الصف مرجع؛ مدخل السجل يُزامَن عليها.
              entry.pinHash = rowData[pk].pinHash;
              entry.pinSalt = rowData[pk].pinSalt;
              delete entry.pin;
            }
          } else {
            rowData = null;
          }
          prepared.push({ rowId: item.rowId, data: rowData });
        }
        const report = [];
        let allOk = true;
        const writeChurches = async () => {
          for (const item of prepared) {
            if (item.data === null) {
              if (prefix === "amanat") {
                report.push({ rowId: item.rowId, ok: false, error: "لا بيانات لهذه الكنيسة في النسخة" });
                allOk = false;
              } else {
                report.push({ rowId: item.rowId, ok: true, skipped: "no-data" });
              }
              continue;
            }
            const ok = await putRow(item.rowId, item.data);
            report.push({ rowId: item.rowId, ok: ok, ...(ok ? {} : { error: "فشلت الكتابة على الخادم" }) });
            if (!ok) allOk = false;
          }
        };
        if (prefix === "amanat") {
          await writeChurches();
          const regOk = await putRow(rowId, nextRegistry);
          report.push({ rowId: rowId, ok: regOk, ...(regOk ? {} : { error: "فشلت كتابة السجل" }) });
          if (!regOk) allOk = false;
          if (regOk && current) {
            for (const cur of current.churches || []) {
              if (!entryById.has(String(cur.id))) {
                const id = "amanat-church-" + cur.id;
                const ok = await deleteRow(id);
                report.push({ rowId: id, ok: ok, deleted: true, ...(ok ? {} : { error: "فشل حذف صف غير موجود في النسخة" }) });
                if (!ok) allOk = false;
              }
            }
          }
        } else {
          const regOk = await putRow(rowId, nextRegistry);
          report.push({ rowId: rowId, ok: regOk });
          if (!regOk) allOk = false;
          await writeChurches();
        }
        clearFailures(rateKey);
        return json({
          ok: allOk, reason: allOk ? undefined : "restore-partial",
          report: report, data: nextRegistry, registry: nextRegistry,
        }, allOk ? 200 : 502);
      }

      // استعادة صفًا صفًا: سجل أو صف كنيسة، للمؤسس وحده.
      const prefix = registryPrefix || info.prefix;
      const registry = await loadRegistry(prefix);
      if (registryPrefix) {
        if (hasPlainPin(data)) {
          return fail(plainPinReason(prefix), 400, "لا يُقبل رمز واضح في سجل النسخة الاحتياطية.");
        }
        const problem = validateRegistryShape(prefix, data);
        if (problem) return fail(prefix === "ajf" ? "invalid-data" : "bad-backup", 400, problem);
        if (hasFounder(registry)) {
          if (!(await founderAuth(prefix, registry))) {
            return authFail(badCredReason(prefix), 403, "الاستعادة للمؤسس وحده.");
          }
        } else if (!(await holderMatches(data.founder, code, pin))) {
          // ثغرة غياب السجل: التحقق مقابل تجزئة مؤسس الملف نفسه، لصف السجل وحده.
          return authFail(badCredReason(prefix), 403, "اعتماد المؤسس لا يطابق سجل ملف النسخة الاحتياطية.");
        }
        if (!(await putRow(rowId, cleanRegistry(clone(data))))) {
          return fail("db-write", 502, "تعذّرت كتابة السجل المستعاد.");
        }
        clearFailures(rateKey);
        return json({ ok: true, rowId: rowId });
      }
      // صف كنيسة مفرد في الاستعادة الصفية.
      if (!hasFounder(registry)) {
        return fail(registryMissingReason(prefix), 404, "استعد سجل المؤسس أولًا ثم صفوف الكنائس.");
      }
      if (!(await founderAuth(prefix, registry))) {
        return authFail(badCredReason(prefix), 403, "الاستعادة للمؤسس وحده.");
      }
      const listed = findEntry(registry, info.churchId) ||
        (registry.deletedChurches || []).find((d) => String(d.id) === info.churchId) || null;
      if (!listed) {
        return fail("church-not-in-registry", 404, "الكنيسة ليست في السجل المستعاد؛ لم يُكتب صفها.");
      }
      if (hasPlainPin(data)) {
        return fail(plainPinReason(prefix), 400, "لا يُقبل رمز واضح في بيانات الكنيسة المستعادة.");
      }
      const problem = validateChurchShape(prefix, data);
      if (problem) return fail(prefix === "ajf" ? "invalid-data" : "bad-backup", 400, problem);
      const entry = findEntry(registry, info.churchId);
      if (entry && String(data[PRIMARY_KEY[prefix]].code) !== entryCode(entry)) {
        return fail("bad-backup", 400, "بيانات الكنيسة المستعادة لا تطابق صاحبها في السجل.");
      }
      if (!(await putRow(rowId, data))) return fail("db-write", 502, "تعذّرت كتابة الصف المستعاد.");
      clearFailures(rateKey);
      return json({ ok: true, rowId: rowId });
    }

    /* ---------- قراءة / كتابة صف كنيسة ---------- */
    if (action === "read" || action === "write") {
      // أمانة السر: قراءة دخول برابط الكنيسة أو بحثًا برقم التعريف.
      if (action === "read" && (rowId === "" || rowId.startsWith("slug:"))) {
        const prefix = "amanat";
        const registry = await loadRegistry(prefix);
        if (hasFounder(registry) && await holderMatches(registry.founder, code, pin)) {
          return authFail("founder-not-allowed", 403,
            "بيانات الكنيسة مغلقة على المؤسس بعد تسليمها؛ الدخول لأمين سرها وحده.");
        }
        let candidates = [];
        if (registry) {
          if (rowId.startsWith("slug:")) {
            const slug = rowId.slice(5);
            const entry = registry.churches.find((c) => c.linkSlug === slug);
            if (entry) candidates = [entry];
          } else {
            candidates = registry.churches.filter((c) => entryCode(c) === code);
          }
        }
        for (const entry of candidates) {
          const id = "amanat-church-" + entry.id;
          const row = await getRow(id);
          if (!row || typeof row !== "object" || !row.secretary) continue;
          if (String(row.secretary.code || "") !== entryCode(entry)) continue;
          if (!(await holderMatches(row.secretary, code, pin))) continue;
          if (name && normalizeName(name) !== normalizeName(row.secretary.name) &&
              normalizeName(name) !== normalizeName(entry.recipientName)) continue;
          if (entry.active === false) {
            return fail("church-inactive", 403, "هذه الكنيسة موقوفة حاليًا.");
          }
          const out = clone(row);
          delete out.session;
          let changed = await migrateHolder(out.secretary, pin);
          const before = JSON.stringify(out);
          await deepMigratePlainPins(out);
          if (JSON.stringify(out) !== before) changed = true;
          out.settings = {
            churchName: entry.churchName || "", country: entry.country || "",
            city: entry.city || "",
            _u: (out.settings && out.settings._u) || new Date().toISOString(),
          };
          if (changed) await putRow(id, out);
          if (out.secretary.name && entry.recipientName !== out.secretary.name ||
              entry.pinHash !== out.secretary.pinHash || entry.pinSalt !== out.secretary.pinSalt) {
            entry.recipientName = out.secretary.name || entry.recipientName;
            entry.pinHash = out.secretary.pinHash;
            entry.pinSalt = out.secretary.pinSalt;
            delete entry.pin;
            entry._u = new Date().toISOString();
            await putRow(REGISTRY_BY_PREFIX[prefix], registry);
          }
          clearFailures(rateKey);
          return json({ ok: true, data: out, meta: authMeta(entry), kind: "secretary", role: "secretary" });
        }
        return authFail("invalid-credentials", 401, "رقم التعريف أو الرمز أو الاسم غير صحيح.");
      }

      const info = churchRowInfo(rowId);
      if (!info) {
        if (PREFIX_BY_REGISTRY[rowId]) {
          const p = PREFIX_BY_REGISTRY[rowId];
          return fail(p === "amanat" ? "founder-only" : "bad-row", 403,
            "سجل المؤسس يُقرأ ويُكتب بإجراءي السجل للمؤسس وحده.");
        }
        return fail("bad-row", 400, "صف كنيسة غير صالح.");
      }
      const prefix = info.prefix;
      const current = await getRow(rowId);

      if (prefix === "single") {
        if (!current || typeof current !== "object" || !holdersOf(current, "single").length) {
          return fail("not-found", 404, "صف بيانات الكنيسة غير موجود بعد.");
        }
        if (await isAnyFounder()) {
          return fail("founder-forbidden", 403, "المؤسس لا يدخل بيانات الكنيسة بعد إنشائها وتسليمها.");
        }
        let caller = null;
        for (const h of holdersOf(current, "single")) {
          if (await holderMatches(h.holder, code, pin)) { caller = h; break; }
        }
        if (!caller) return authFail("unauthorized", 401, "رقم التعريف أو الرمز غير صحيح.");
        clearFailures(rateKey);
        if (action === "read") {
          const out = clone(current);
          delete out.session;
          if (await migrateDataHolders(out, "single")) await putRow(rowId, out);
          return json({ ok: true, data: out, kind: caller.primary ? "pastor" : "member" });
        }
        if (!data || typeof data !== "object") return fail("bad-request", 400, "بيانات الكتابة غير صالحة.");
        if (hasPlainPin(data)) return fail("plain-pin-forbidden", 400, "رُفضت الكتابة لأن فيها رمزًا واضحًا غير مجزّأ.");
        const problem = validateChurchShape("single", data);
        if (problem) return fail("bad-request", 400, problem);
        if (current.pastor && String(data.pastor.code) !== String(current.pastor.code)) {
          return fail("owner-immutable", 403, "رقم تعريف الراعي لا يُغيَّر داخل بيانات الكنيسة.");
        }
        if (!caller.primary) {
          // عضو: لا يغيّر اعتماد الراعي ولا اعتماد غيره؛ رمزه هو وحده.
          if (current.pastor && (data.pastor.pinHash !== current.pastor.pinHash ||
              data.pastor.pinSalt !== current.pastor.pinSalt)) {
            return fail("owner-immutable", 403, "اعتماد الراعي لا يُغيَّر من حساب عضو.");
          }
          for (const oldM of current.members || []) {
            const nextM = (data.members || []).find((x) => String(x.id) === String(oldM.id));
            if (!nextM) continue;
            const isSelf = String(oldM.code || "") === code;
            if (String(nextM.code || "") !== String(oldM.code || "")) {
              return fail("accounts-immutable", 403, "رقم تعريف عضو لا يُغيَّر من حساب عضو آخر.");
            }
            if (!isSelf && oldM.pinHash && oldM.pinSalt &&
                (nextM.pinHash !== oldM.pinHash || nextM.pinSalt !== oldM.pinSalt)) {
              return fail("accounts-immutable", 403, "اعتماد عضو آخر لا يُغيَّر من حساب عضو.");
            }
          }
        }
        if (!(await putRow(rowId, data))) return fail("db-write", 502, "تعذّرت كتابة بيانات الكنيسة.");
        return json({ ok: true, kind: caller.primary ? "pastor" : "member" });
      }

      const registry = await loadRegistry(prefix);
      const entry = findEntry(registry, info.churchId);
      const isFounder = hasFounder(registry) &&
        !!(await holderMatches(registry.founder, code, pin));
      // رفض المؤسس صراحة؛ في الصندوق يسبقه غياب الصف حتى يُنشأ عند
      // أول دخول للمستقبِل كما صُمم عميله.
      if (isFounder && (prefix !== "fund" || current)) {
        return authFail(founderReason(prefix), 403,
          "بيانات كل كنيسة مغلقة على المؤسس بعد تسليمها لصاحبها.");
      }
      if (!current || typeof current !== "object") {
        if (prefix === "amanat") {
          return action === "write"
            ? fail("church-not-found", 404, "هذه الكنيسة غير موجودة أو حُذفت.")
            : authFail("invalid-credentials", 401, "رقم التعريف أو الرمز غير صحيح.");
        }
        return fail("row-not-found", 404, "صف بيانات الكنيسة غير موجود بعد.");
      }
      if (prefix === "ajf" && !hasFounder(registry)) {
        return fail("registry-not-found", 404, "لا سجل مؤسس بعد.");
      }
      // التحقق من اعتماد داخل بيانات الصف الحالي نفسه، لا المرسلة.
      let caller = null;
      for (const h of holdersOf(current, prefix)) {
        if (prefix === "ajf") {
          if (role === "member" && h.primary) continue;
          if (role === "pastor" && !h.primary) continue;
        }
        if (!(await holderMatches(h.holder, code, pin))) continue;
        if (prefix === "fund" && !h.primary && h.holder.active === false) {
          return fail("account-inactive", 403, "هذا الحساب موقوف حاليًا.");
        }
        if (name && h.primary) {
          const holderName = h.holder.name || entryName(entry);
          if (normalizeName(name) !== normalizeName(holderName) &&
              normalizeName(name) !== normalizeName(entryName(entry))) {
            continue;
          }
        }
        caller = h;
        break;
      }
      if (!caller) {
        return authFail(badCredReason(prefix), prefix === "amanat" ? 401 : 403,
          "رقم التعريف أو الرمز غير صحيح في هذه الكنيسة.");
      }
      // إيقاف الكنيسة أو حذفها من السجل يمنع الدخول بعد التحقق.
      if (!entry) {
        if (prefix === "amanat") return fail("church-not-found", 404, "هذه الكنيسة غير موجودة أو حُذفت.");
        if (prefix === "fund") return fail("church-inactive", 403, "هذه الكنيسة موقوفة حاليًا.");
        return fail("church-not-found", 404, "هذه الكنيسة ليست في السجل.");
      }
      if (entry.active === false) {
        return fail("church-inactive", 403, "هذه الكنيسة موقوفة حاليًا.");
      }
      if (prefix === "amanat" &&
          String(current.secretary.code || "") !== entryCode(entry)) {
        return authFail("invalid-credentials", 401, "رقم التعريف أو الرمز غير صحيح.");
      }
      clearFailures(rateKey);

      if (action === "read") {
        const out = clone(current);
        delete out.session;
        let changed = false;
        if (prefix === "amanat") {
          changed = await migrateHolder(out.secretary, pin);
          const before = JSON.stringify(out);
          await deepMigratePlainPins(out);
          if (JSON.stringify(out) !== before) changed = true;
          out.settings = {
            churchName: entry.churchName || "", country: entry.country || "",
            city: entry.city || "",
            _u: (out.settings && out.settings._u) || new Date().toISOString(),
          };
        } else {
          changed = await migrateDataHolders(out, prefix);
        }
        if (changed) await putRow(rowId, out);
        if (prefix === "amanat" &&
            (entry.recipientName !== out.secretary.name ||
             entry.pinHash !== out.secretary.pinHash ||
             entry.pinSalt !== out.secretary.pinSalt)) {
          entry.recipientName = out.secretary.name || entry.recipientName;
          entry.pinHash = out.secretary.pinHash;
          entry.pinSalt = out.secretary.pinSalt;
          delete entry.pin;
          entry._u = new Date().toISOString();
          await putRow(REGISTRY_BY_PREFIX[prefix], registry);
        }
        return json({
          ok: true, data: out, meta: authMeta(entry),
          kind: caller.kind, role: caller.kind,
        });
      }

      // write: التحقق من الصف الحالي تم أعلاه، والآن سلامة الجديد.
      if (!data || typeof data !== "object") {
        return fail("bad-request", 400, "بيانات الكتابة غير صالحة.");
      }
      if (hasPlainPin(data)) {
        return fail(plainPinReason(prefix), 400, "رُفضت الكتابة لأن فيها رمزًا واضحًا غير مجزّأ.");
      }
      const problem = validateChurchShape(prefix, data);
      if (problem) {
        return fail(prefix === "ajf" ? "invalid-data" : "bad-request", 400, problem);
      }
      const pk = PRIMARY_KEY[prefix];
      const oldPrimary = current[pk];
      const newPrimary = data[pk];
      if (String(newPrimary.code || "") !== String(oldPrimary.code || "")) {
        return fail(prefix === "ajf" ? "invalid-data" : "owner-immutable", 403,
          "رقم تعريف صاحب الكنيسة لا يُغيَّر داخل بياناتها.");
      }
      if (prefix === "fund") {
        // رمز المستقبِل من المؤسس وحده ولا يُغيَّر من داخل الكنيسة.
        if (oldPrimary.pinHash && oldPrimary.pinSalt) {
          if (newPrimary.pinHash !== oldPrimary.pinHash ||
              newPrimary.pinSalt !== oldPrimary.pinSalt) {
            return fail("owner-immutable", 403, "رمز المستقبِل لا يُغيَّر من داخل الكنيسة.");
          }
        } else if (typeof oldPrimary.pin === "string" && oldPrimary.pin) {
          if (!(await verifyHolder(newPrimary, oldPrimary.pin))) {
            return fail("owner-immutable", 403, "رمز المستقبِل لا يُغيَّر من داخل الكنيسة.");
          }
        }
        if (!caller.primary) {
          // حساب عادي: لا يضيف حسابات ولا يغيّر رموز غيره أو
          // صلاحياتهم؛ رمزه هو وحده يقدر تغييره.
          const oldList = Array.isArray(current.accounts) ? current.accounts : [];
          const newList = Array.isArray(data.accounts) ? data.accounts : [];
          if (oldList.length !== newList.length) {
            return fail("accounts-immutable", 403, "الحسابات يديرها المستقبِل وحده.");
          }
          for (const oldAcc of oldList) {
            const nextAcc = newList.find((a) => String(a.id) === String(oldAcc.id));
            if (!nextAcc) return fail("accounts-immutable", 403, "الحسابات يديرها المستقبِل وحده.");
            const isSelf = String(oldAcc.code || "") === code;
            if (String(nextAcc.code || "") !== String(oldAcc.code || "") ||
                nextAcc.role !== oldAcc.role ||
                (nextAcc.active === false) !== (oldAcc.active === false)) {
              return fail("accounts-immutable", 403, "الحسابات يديرها المستقبِل وحده.");
            }
            if (!isSelf) {
              if (oldAcc.pinHash && oldAcc.pinSalt) {
                if (nextAcc.pinHash !== oldAcc.pinHash || nextAcc.pinSalt !== oldAcc.pinSalt) {
                  return fail("accounts-immutable", 403, "اعتماد حساب آخر لا يُغيَّر من حساب عادي.");
                }
              } else if (typeof oldAcc.pin === "string" && oldAcc.pin) {
                if (!(await verifyHolder(nextAcc, oldAcc.pin))) {
                  return fail("accounts-immutable", 403, "اعتماد حساب آخر لا يُغيَّر من حساب عادي.");
                }
              }
            }
          }
        }
      }
      if (prefix === "ajf" && !caller.primary) {
        // عضو: لا يغيّر اعتماد الراعي ولا اعتماد غيره؛ رمزه هو وحده.
        if (newPrimary.pinHash !== oldPrimary.pinHash ||
            newPrimary.pinSalt !== oldPrimary.pinSalt) {
          return fail("owner-immutable", 403, "اعتماد الراعي لا يُغيَّر من حساب عضو.");
        }
        for (const oldM of current.members || []) {
          const nextM = (data.members || []).find((x) => String(x.id) === String(oldM.id));
          if (!nextM) continue;
          const isSelf = String(oldM.code || "") === code;
          if (String(nextM.code || "") !== String(oldM.code || "")) {
            return fail("accounts-immutable", 403, "رقم تعريف عضو لا يُغيَّر من حساب عضو آخر.");
          }
          if (!isSelf && oldM.pinHash && oldM.pinSalt &&
              (nextM.pinHash !== oldM.pinHash || nextM.pinSalt !== oldM.pinSalt)) {
            return fail("accounts-immutable", 403, "اعتماد عضو آخر لا يُغيَّر من حساب عضو.");
          }
        }
      }
      const next = clone(data);
      delete next.session;
      if (prefix === "amanat") {
        if (!String(next.secretary.name || "").trim()) {
          return fail("bad-request", 400, "اسم أمين السر ناقص في بيانات الكتابة.");
        }
        // اسم الكنيسة وبياناتها الوصفية من سجل المؤسس وحده.
        next.settings = {
          churchName: entry.churchName || "", country: entry.country || "",
          city: entry.city || "",
          _u: (next.settings && next.settings._u) || new Date().toISOString(),
        };
      }
      if (prefix === "fund" && next.settings && typeof next.settings === "object") {
        next.settings.churchName = entry.churchName || next.settings.churchName || "";
      }
      if (!(await putRow(rowId, next))) {
        return fail("db-write", 502, "تعذّرت كتابة بيانات الكنيسة.");
      }
      if (prefix === "amanat" &&
          (entry.recipientName !== next.secretary.name ||
           entry.pinHash !== next.secretary.pinHash ||
           entry.pinSalt !== next.secretary.pinSalt)) {
        // تغيير أمين السر اسمه أو رمزه يُزامَن في السجل تجزئةً فقط.
        entry.recipientName = next.secretary.name;
        entry.pinHash = next.secretary.pinHash;
        entry.pinSalt = next.secretary.pinSalt;
        delete entry.pin;
        entry._u = new Date().toISOString();
        await putRow(REGISTRY_BY_PREFIX[prefix], registry);
      }
      return json({
        ok: true, data: next, meta: authMeta(entry),
        kind: caller.kind, role: caller.kind,
      });
    }

    return fail("unknown-action", 400, "إجراء غير معروف عند وسيط بيانات الكنائس.");
  } catch (e) {
    return fail("gateway-error", 502,
      "تعذّر الوصول إلى قاعدة البيانات: " + String((e && e.message) || e));
  }
}

if (typeof Deno !== "undefined" && Deno.serve) {
  Deno.serve((req) => handleGateway(req, {
    env: (k) => Deno.env.get(k),
    fetch: fetch,
  }));
}
