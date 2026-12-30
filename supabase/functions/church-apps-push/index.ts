// Supabase Edge Function: church-apps-push (وسيط موحّد)
// يرسل الإشعارات الفورية لتطبيقَي «أمانة السر» و«صندوق الكنيسة» (نسختا
// الكنائس) بمفتاح OneSignal REST المحفوظ سرًا على الخادم فقط؛ المفتاح لا
// يوضع في كود أي تطبيق ولا على أي جهاز مستقبِل ولا يلصقه أحد.
// مصدر هذا الوسيط متماثل حرفيًا في التطبيقين
// (supabase/functions/church-apps-push/index.ts) ويُنشر مرة واحدة فقط على
// مشروع Supabase نفسه، من أيٍّ من النسختين:
//   supabase functions deploy church-apps-push
//   supabase secrets set ONESIGNAL_REST_API_KEY=<المفتاح من لوحة OneSignal>
// SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY يوفّرهما Supabase تلقائيًا للدالة.
// نفس تطبيق OneSignal ونفس النطاق gadodsaid.github.io كما في «عند قدمي
// يسوع»، والربط مستقل لكل تطبيق: amanat:<churchId>:<code> لأمانة السر
// وfund:<churchId>:<code> لصندوق الكنيسة، مع وسوم app/church/role.
// التحقق والمستلمون خادميًا حصرًا: يقرأ الوسيط صف الكنيسة
// (amanat-church-<id> أو fund-church-<id>)، ويجد طلب الإشعار المتزامن
// فيه، ويتحقق من وجود مصدره (إشعار/حركة/دين/تجريبي من شخص معروف)،
// ويبني نص الإشعار من بيانات الصف لا من نصّ يرسله العميل، ويحسب
// المستلمين من البيانات (أمين السر؛ أو المستقبِل والحسابات المفعّلة
// عدا المُدخِل)، ويمنع التكرار بوسم الطلب processing ثم sent في الصف.
// صفر مستلمين أو لا طرف آخر = فشل ظاهر يبقى معه الطلب منتظرًا.
const ONESIGNAL_APP_ID = "3ff4f560-d425-4529-8902-74e48b778537";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
const CURRENCY_LABELS: Record<string, string> = { SYP: "ل.س", USD: "$", EUR: "€" };
function money(amount: unknown, currency: unknown) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${CURRENCY_LABELS[String(currency)] || "ل.س"}`;
}
function cleanUrl(v: unknown, app: string) {
  // رابط التطبيق كما أرسله العميل من موقعه الفعلي، على نطاق النشر نفسه فقط
  try {
    const u = new URL(String(v || ""));
    if (u.protocol === "https:" && u.hostname === "gadodsaid.github.io") return u.toString();
  } catch (_) { /* fallback below */ }
  // احتياطي فقط إن لم يصل رابط صالح؛ يُتحقق من مسار النشر الفعلي عند النشر
  return app === "amanat"
    ? "https://gadodsaid.github.io/amanat-alsirr-churches-pwa/"
    : "https://gadodsaid.github.io/amin-alsunduq-churches-pwa/";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, reason: "method" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const oneSignalKey = Deno.env.get("ONESIGNAL_REST_API_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return json({ ok: false, reason: "relay-not-configured", detail: "وسيط الإشعارات غير مهيأ على الخادم." }, 503);
  }
  if (!oneSignalKey) {
    return json({ ok: false, reason: "relay-key-missing", detail: "سرّ مفتاح OneSignal غير مضبوط في الوسيط الخادمي." }, 503);
  }

  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch (_) { return json({ ok: false, reason: "bad-json" }, 400); }
  const rowId = String(payload.rowId || "");
  const requestId = String(payload.requestId || "");
  const match = rowId.match(/^(amanat|fund)-church-([A-Za-z0-9_-]+)$/);
  if (!match || !requestId) return json({ ok: false, reason: "bad-request" }, 400);
  const app = match[1]; // amanat | fund
  const churchId = match[2];

  const sbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const read = await fetch(
    `${supabaseUrl}/rest/v1/app_state?id=eq.${encodeURIComponent(rowId)}&select=data`,
    { headers: sbHeaders },
  );
  if (!read.ok) return json({ ok: false, reason: "db-read", detail: `HTTP ${read.status}` }, 502);
  const rows = await read.json().catch(() => []);
  const data = rows?.[0]?.data;
  if (!data || typeof data !== "object") return json({ ok: false, reason: "row-not-found" }, 404);
  const requests = Array.isArray(data.pushRequests) ? data.pushRequests : [];
  const request = requests.find((x: any) => x && x.id === requestId);
  if (!request) return json({ ok: false, reason: "request-not-found" }, 404);
  if (request.status === "sent") {
    return json({ ok: true, duplicate: true, recipients: typeof request.recipients === "number" ? request.recipients : null });
  }
  if (
    request.status === "processing" && request.claimedAt &&
    Date.now() - new Date(request.claimedAt).getTime() < 120000
  ) {
    return json({ ok: false, reason: "in-progress", detail: "جارٍ الإرسال من جهاز آخر الآن." }, 409);
  }

  // التحقق من المصدر وبناء النص وحساب المستلمين من بيانات الصف حصرًا.
  let heading = "";
  let text = "";
  let codes: string[] = [];
  if (app === "amanat") {
    heading = "أمانة السر" + (data.settings?.churchName ? ` — ${data.settings.churchName}` : "");
    const secretaryCode = data.secretary?.code ? String(data.secretary.code) : "";
    if (request.kind === "notification") {
      const notif = (data.notifications || []).find((n: any) => n && n.id === request.sourceId);
      if (!notif) return json({ ok: false, reason: "source-not-found" }, 404);
      text = `${String(notif.title || "")}${notif.text ? `: ${String(notif.text)}` : ""}`.slice(0, 300);
      codes = secretaryCode ? [secretaryCode] : [];
    } else if (request.kind === "test") {
      if (!secretaryCode || String(request.fromCode || "") !== secretaryCode) {
        return json({ ok: false, reason: "source-not-found" }, 404);
      }
      text = "إشعار تجريبي من تطبيق أمانة السر ✓";
      codes = [secretaryCode];
    } else {
      return json({ ok: false, reason: "unknown-kind" }, 400);
    }
  } else {
    heading = "صندوق الكنيسة" + (data.settings?.churchName ? ` — ${data.settings.churchName}` : "");
    const people: string[] = [];
    if (data.owner?.code) people.push(String(data.owner.code));
    for (const a of data.accounts || []) {
      if (a && a.active !== false && a.code) people.push(String(a.code));
    }
    const others = (creatorCode: string) =>
      [...new Set(people)].filter((c) => c !== creatorCode);
    if (request.kind === "transaction") {
      const tx = (data.transactions || []).find((t: any) => t && t.id === request.sourceId);
      if (!tx) return json({ ok: false, reason: "source-not-found" }, 404);
      text = `${tx.createdByName ? `سجّل ${tx.createdByName}: ` : ""}${tx.type === "income" ? "وارد" : "مصروف"} ${String(tx.category || "")} ${money(tx.amount, tx.currency)}${tx.person ? ` · ${tx.person}` : ""}${tx.note ? ` · ${tx.note}` : ""}`.slice(0, 300);
      codes = others(String(tx.createdByCode || request.fromCode || ""));
    } else if (request.kind === "debt") {
      const debt = (data.debts || []).find((d: any) => d && d.id === request.sourceId);
      if (!debt) return json({ ok: false, reason: "source-not-found" }, 404);
      text = `${debt.createdByName ? `سجّل ${debt.createdByName}: ` : ""}${debt.direction === "toChurch" ? "للكنيسة عند" : "على الكنيسة لـ"} ${String(debt.person || "")} ${money(debt.amount, debt.currency)}${debt.dueDate ? ` · الاستحقاق ${debt.dueDate}` : ""}${debt.note ? ` · ${debt.note}` : ""}`.slice(0, 300);
      codes = others(String(debt.createdByCode || request.fromCode || ""));
    } else if (request.kind === "test") {
      const fromCode = String(request.fromCode || "");
      if (!people.includes(fromCode)) return json({ ok: false, reason: "source-not-found" }, 404);
      text = "إشعار تجريبي من تطبيق صندوق الكنيسة ✓";
      codes = [fromCode];
    } else {
      return json({ ok: false, reason: "unknown-kind" }, 400);
    }
  }
  if (!text.trim()) return json({ ok: false, reason: "empty-text" }, 400);
  codes = [...new Set(codes.filter(Boolean))];
  if (!codes.length) {
    return json({
      ok: false,
      reason: request.kind === "test" ? "no-recipients" : "no-other-recipients",
      detail: "لا طرف آخر موجود بعد غير المُدخِل ليصله الإشعار.",
    }, 502);
  }
  const externalIds = codes.map((c) => `${app}:${churchId}:${c}`);

  const writeRow = async () => {
    data.pushRequests = requests.slice(-50);
    const w = await fetch(`${supabaseUrl}/rest/v1/app_state`, {
      method: "POST",
      headers: { ...sbHeaders, Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ id: rowId, data, updated_at: new Date().toISOString() }),
    }).catch(() => null);
    return !!(w && w.ok);
  };

  // حجز الطلب قبل الإرسال لمنع التكرار من جهازين في الوقت نفسه.
  request.status = "processing";
  request.claimedAt = new Date().toISOString();
  request._u = request.claimedAt;
  if (!await writeRow()) {
    return json({ ok: false, reason: "claim-failed", detail: "تعذّر حجز طلب الإشعار على الخادم، فلم يُرسل حتى لا يتكرر." }, 502);
  }

  const push = await fetch("https://api.onesignal.com/notifications?c=push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${oneSignalKey}` },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      headings: { en: heading, ar: heading },
      contents: { en: text, ar: text },
      url: cleanUrl(payload.appUrl, app),
      include_aliases: { external_id: externalIds },
      target_channel: "push",
    }),
  }).catch(() => null);
  const result = push ? await push.json().catch(() => ({})) : {};

  if (!push || !push.ok || !result.id || result.recipients === 0) {
    // فشل ظاهر: يرجع الطلب منتظرًا ليُعاد، ولا يُوسم مُرسلًا أبدًا.
    request.status = "pending";
    request.claimedAt = null;
    request.attempts = (Number(request.attempts) || 0) + 1;
    request.lastError = result.recipients === 0
      ? "لا مستلم فوري مطابق بعد: لم يُفعّل أحد الإشعارات الفورية أو لم يكتمل ربطها."
      : (Array.isArray(result.errors) ? result.errors.join("؛ ") : `HTTP ${push ? push.status : "network"}`);
    request._u = new Date().toISOString();
    await writeRow();
    return json({
      ok: false,
      reason: result.recipients === 0 ? "no-recipients" : "onesignal",
      detail: request.lastError,
    }, 502);
  }

  request.status = "sent";
  request.sentAt = new Date().toISOString();
  request._u = request.sentAt;
  request.claimedAt = null;
  request.lastError = null;
  request.recipients = typeof result.recipients === "number" ? result.recipients : null;
  await writeRow();
  return json({ ok: true, recipients: request.recipients });
});
