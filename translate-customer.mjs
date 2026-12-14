// Run from the project root:  node translate-customer.mjs
import fs from "node:fs";

const AR = `Welcome back, {n}!|أهلاً بعودتك، {n}!
Here is an overview of your account|هيدي نظرة عامة على حسابك
Current balance|الرصيد الحالي
No balance due|لا يوجد رصيد مستحق
View bill details|عرض تفاصيل الفاتورة
Latest bill usage|استهلاك آخر فاتورة
No bills yet|لا توجد فواتير بعد
No bills yet.|لا توجد فواتير بعد.
Usage will appear after your first bill.|سيظهر الاستهلاك بعد أول فاتورة.
Unpaid bills|فواتير غير مدفوعة
Bills waiting for payment|فواتير بانتظار الدفع
Not billed yet|لم تُفوتر بعد
Accepted readings without a bill|قراءات مقبولة بدون فاتورة
Paid in {m}|المدفوع في {m}
Via {m}|عبر {m}
Last meter reading|آخر قراءة للعداد
None|لا يوجد
No readings yet|لا توجد قراءات بعد
No readings yet.|لا توجد قراءات بعد.
Recent bills|أحدث الفواتير
Recent readings|أحدث القراءات
View all|عرض الكل
PAID|مدفوعة
UNPAID|غير مدفوعة
NOT BILLED|لم تُفوتر
ACCEPTED|مقبولة
PENDING|قيد المراجعة
REJECTED|مرفوضة
ACTIVE|نشط
UNKNOWN|غير معروف
Your consumption|استهلاكك
Follow your electricity usage month by month|تابع استهلاكك للكهرباء شهراً بشهر
Your consumption will appear after your first bill.|سيظهر استهلاكك بعد أول فاتورة.
Latest billed month|آخر شهر مفوتر
Monthly average|المعدل الشهري
Highest month|أعلى شهر
Total usage shown|مجموع الاستهلاك المعروض
Average cost per kWh|معدل كلفة الكيلوواط
Last 12 billed months at most|آخر 12 شهراً مفوتراً كحد أقصى
All bills, fees included|كل الفواتير مع الرسوم
Billed usage by month (kWh)|الاستهلاك المفوتر حسب الشهر (kWh)
Details by bill|التفاصيل حسب الفاتورة
Month|الشهر
Previous|السابقة
Current|الحالية
Usage|الاستهلاك
Price per kWh|سعر الكيلوواط
Amount|المبلغ
Status|الحالة
Bills & Payments|الفواتير والمدفوعات
View and manage your electricity bills and meter readings (Cash payments only).|اطّلع على فواتير الكهرباء وقراءات العداد (الدفع نقداً فقط).
Download statement|تنزيل كشف الحساب
Dismiss|إغلاق
Cash only|نقداً فقط
Info|معلومات
Pay Cash|ادفع نقداً
Your overview|نظرة عامة
Billing period|فترة الفوترة
Usage this period|استهلاك هذه الفترة
Awaiting payment|بانتظار الدفع
Billing history|سجل الفواتير
Your statements and payment records|كشوفاتك وسجل مدفوعاتك
Search month, invoice or worker...|ابحث بالشهر أو الفاتورة أو الموظف...
No bills match your search.|لا توجد فواتير مطابقة.
No bills found for your account yet.|لا توجد فواتير لحسابك بعد.
Invoice|الفاتورة
Billing month|شهر الفوترة
Due date|تاريخ الاستحقاق
Consumption|الاستهلاك
Details|التفاصيل
View|عرض
Meter readings history|سجل قراءات العداد
All readings submitted by workers for your meter with payment status|كل القراءات التي سجلها الموظفون لعدادك مع حالة الدفع
All|الكل
Paid|مدفوعة
Unpaid|غير مدفوعة
No meter readings match this filter.|لا توجد قراءات مطابقة.
Reading|القراءة
Read by|قرأها
Read on|تاريخ القراءة
Reading status|حالة القراءة
Payment status|حالة الدفع
Photo|الصورة
Payments are accepted in Cash only at the billing office or through the collector.|الدفع نقداً فقط في مكتب الفوترة أو عبر الجابي.
Customer since|مشترك منذ`;

const dict = Object.fromEntries(AR.split("\n").map((l) => l.split("|")));

fs.writeFileSync("components/customer/T.tsx", `"use client";

import { useI18n } from "@/i18n/provider";

const AR: Record<string, string> = ${JSON.stringify(dict, null, 2)};

type Vars = Record<string, string | number>;

export function useTr() {
  const { lang } = useI18n();
  return (s: string, v: Vars = {}) =>
    Object.entries(v).reduce((out, [k, x]) => out.replace("{" + k + "}", String(x)), lang === "ar" ? (AR[s] ?? s) : s);
}

export default function T({ s, v }: { s: string; v?: Vars }) {
  return <>{useTr()(s, v)}</>;
}
`);

const t = (s) => `<T s="${s}" />`;
const text = (...list) => list.map((s) => [`>${s}<`, `>${t(s)}<`]);
const quoted = (...list) => list.map((s) => [`"${s}"`, `tr("${s}")`]);

const files = {
  "app/customer/page.tsx": [
    ["Welcome back, {firstName(customer.fullName)}!", `<T s="Welcome back, {n}!" v={{ n: firstName(customer.fullName) }} />`],
    ...text("Here is an overview of your account"),
  ],
  "components/customer/OverviewCards.tsx": [
    ...text("Current balance", "Latest bill usage", "Usage will appear after your first bill.", "Recent bills", "Recent readings", "View all", "No bills yet.", "No readings yet."),
    ['{hasBalance ? summary.dueDateLabel : "No balance due"}', `{hasBalance ? summary.dueDateLabel : ${t("No balance due")}}`],
    ["View bill details <ArrowRight", `${t("View bill details")} <ArrowRight`],
    ['?? "No bills yet"', `?? ${t("No bills yet")}`],
    ['label: "Unpaid bills"', `label: ${t("Unpaid bills")}`],
    ['note: "Bills waiting for payment"', `note: ${t("Bills waiting for payment")}`],
    ['label: "Not billed yet"', `label: ${t("Not billed yet")}`],
    ['note: "Accepted readings without a bill"', `note: ${t("Accepted readings without a bill")}`],
    ["label: `Paid in ${summary.paidMonthLabel}`", 'label: <T s="Paid in {m}" v={{ m: summary.paidMonthLabel }} />'],
    ["note: `Via ${summary.paymentMethodLabel}`", 'note: <T s="Via {m}" v={{ m: summary.paymentMethodLabel }} />'],
    ['label: "Last meter reading"', `label: ${t("Last meter reading")}`],
    [': "None",', `: ${t("None")},`],
    [': "No readings yet",', `: ${t("No readings yet")},`],
    ["key={s.label}", "key={s.tone}"],
    ['{b.billStatus.replace("_", " ")}', '<T s={b.billStatus.replace("_", " ")} />'],
    [">{r.status}<", "><T s={r.status} /><"],
    ['{(r.linkedBillStatus ?? "NOT BILLED").replace("_", " ")}', '<T s={(r.linkedBillStatus ?? "NOT BILLED").replace("_", " ")} />'],
  ],
  "app/customer/consumption/page.tsx": [
    ...text("Your consumption", "Follow your electricity usage month by month", "Billed usage by month (kWh)", "Details by bill"),
    ...["Latest billed month", "Monthly average", "Highest month", "Total usage shown", "Average cost per kWh", "Last meter reading"].map((s) => [`["${s}",`, `[${t(s)},`]),
    ['"Last 12 billed months at most"', t("Last 12 billed months at most")],
    ['"All bills, fees included"', t("All bills, fees included")],
    [">Your consumption will appear after your first bill.<", `>${t("Your consumption will appear after your first bill.")}<`],
    ["key={label}", "key={i}"],
    ["<th key={h}>{h}</th>", "<th key={h}><T s={h} /></th>"],
    ['{b.billStatus.replace("_", " ")}', '<T s={b.billStatus.replace("_", " ")} />'],
  ],
  "app/customer/profile/page.tsx": [
    ["Customer since {customer.registrationDate}", `${t("Customer since")} {customer.registrationDate}`],
    ['{customer.customerStatus ?? "UNKNOWN"}', '<T s={customer.customerStatus ?? "UNKNOWN"} />'],
  ],
  "components/customer/CustomerBillingSection.tsx": [
    ["const [selectedBill,", "const tr = useTr();\n  const [selectedBill,"],
    [">Bills &amp; Payments<", '>{tr("Bills & Payments")}<'],
    ["View and manage your electricity bills and meter readings (Cash payments only).", '{tr("View and manage your electricity bills and meter readings (Cash payments only).")}'],
    ["<Download size={16} /> Download statement", '<Download size={16} /> {tr("Download statement")}'],
    [">Dismiss<", '>{tr("Dismiss")}<'],
    ["<Wallet size={22} /> Current balance", '<Wallet size={22} /> {tr("Current balance")}'],
    ["<BarChart3 size={22} /> Your overview", '<BarChart3 size={22} /> {tr("Your overview")}'],
    ...quoted("No balance due", "Billing period", "Usage this period", "Awaiting payment"),
    ...["Cash only", "Info", "Billing history", "Your statements and payment records", "All readings submitted by workers for your meter with payment status", "No meter readings match this filter."].map((s) => [`>${s}<`, `>{tr("${s}")}<`]),
    ["label: `Paid in ${paidMonthLabel}`", 'label: tr("Paid in {m}", { m: paidMonthLabel })'],
    ['"Payments are accepted in Cash only at the billing office or through the collector."', 'tr("Payments are accepted in Cash only at the billing office or through the collector.")'],
    ["Pay Cash •", '{tr("Pay Cash")} •'],
    ["<FileText size={16} /> View bill details", '<FileText size={16} /> {tr("View bill details")}'],
    ['placeholder="Search month, invoice or worker..."', 'placeholder={tr("Search month, invoice or worker...")}'],
    ['? "No bills match your search." : "No bills found for your account yet."', '? tr("No bills match your search.") : tr("No bills found for your account yet.")'],
    ["<th key={h}>{h}</th>", "<th key={h}>{tr(h)}</th>"],
    ["Meter readings history (", '{tr("Meter readings history")} ('],
    ['{tab === "ALL" ? "All" : tab === "PAID" ? "Paid" : "Unpaid"}', '{tr(tab === "ALL" ? "All" : tab === "PAID" ? "Paid" : "Unpaid")}'],
    ['{bill.billStatus.replace("_", " ")}', '{tr(bill.billStatus.replace("_", " "))}'],
    ["{r.status} </span>", "{tr(r.status)} </span>"],
    ['{billUpper.replace("_", " ")}', '{tr(billUpper.replace("_", " "))}'],
    ["<Eye size={14} /> View", '<Eye size={14} /> {tr("View")}'],
  ],
};

// match the text even if line breaks or spaces differ
const pattern = (s) =>
  new RegExp(s.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/([<>])/g, "\\s*$1\\s*")).join("\\s*"), "g");

for (const [path, list] of Object.entries(files)) {
  if (!fs.existsSync(path)) { console.log("MISSING FILE:", path); continue; }
  let code = fs.readFileSync(path, "utf8");
  if (code.includes("@/components/customer/T\"")) { console.log("already done:", path); continue; }
  for (const [find, put] of list) {
    const re = pattern(find);
    if (!re.test(code)) { console.log("not found in", path, "->", find); continue; }
    code = code.replace(re, () => put);
  }
  const imp = path.includes("BillingSection")
    ? 'import { useTr } from "@/components/customer/T";\n'
    : 'import T from "@/components/customer/T";\n';
  code = code.replace(/^import /m, () => imp + "import ");
  fs.writeFileSync(path, code);
  console.log("translated:", path);
}