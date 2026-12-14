// Run from the project root:  node translate-dates.mjs
import fs from "node:fs";

function edit(path, edits) {
  if (!fs.existsSync(path)) return console.log("MISSING FILE:", path);
  let code = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [find, put] of edits) {
    if (code.includes(put)) continue; // already done
    if (!code.includes(find)) { console.log("not found in", path, "->", find); continue; }
    code = code.split(find).join(put);
  }
  fs.writeFileSync(path, code);
  console.log("done:", path);
}

edit("lib/customer.ts", [
  ['import { cacheLife, cacheTag } from "next/cache";',
   'import { cacheLife, cacheTag } from "next/cache";\nimport { cookies } from "next/headers";'],
  ["const formatDate = (value: string) => {",
   'const isArabic = async () => (await cookies()).get("lang")?.value === "ar";\nconst AR_LOCALE = "ar-LB-u-nu-latn";\n\nconst formatDate = (value: string, ar = false) => {'],
  [': d.toLocaleDateString("en-GB", {', ': d.toLocaleDateString(ar ? AR_LOCALE : "en-GB", {'],
  ['const formatMonth = (value: string | Date) =>', 'const formatMonth = (value: string | Date, ar = false) =>'],
  ['new Date(value).toLocaleDateString("en-US", {', 'new Date(value).toLocaleDateString(ar ? AR_LOCALE : "en-US", {'],
  // "customer since" date
  ["return { customer: await loadCustomer(user.customerId), error: null };",
   "let customer = await loadCustomer(user.customerId);\n      if (customer?.registrationDate && (await isArabic())) {\n        customer = { ...customer, registrationDate: formatDate(customer.registrationDate, true) };\n      }\n      return { customer, error: null };"],
  ["const sql = getSql();\n\n  const [billRows", "const sql = getSql();\n  const ar = await isArabic();\n\n  const [billRows"],
  ["formatMonth(b.billing_period)", "formatMonth(b.billing_period, ar)"],
  ["formatDate(b.due_date)", "formatDate(b.due_date, ar)"],
  ["formatDate(mr.reading_date)", "formatDate(mr.reading_date, ar)"],
  ["formatMonth(now)", "formatMonth(now, ar)"],
  ['|| "Field Worker"', '|| (ar ? "موظف ميداني" : "Field Worker")'],
  ['?? "Current Period"', '?? (ar ? "الفترة الحالية" : "Current Period")'],
  ["? `Payment due by ${oldestUnpaid.dueDate}`", "? `${ar ? \"الدفع قبل\" : \"Payment due by\"} ${oldestUnpaid.dueDate}`"],
  [': "No upcoming due date",', ': ar ? "لا يوجد موعد استحقاق" : "No upcoming due date",'],
  ['rawPayments[0]?.payment_method || "Cash",',
   '((m) => (ar && /^cash$/i.test(m) ? "نقداً" : m))(rawPayments[0]?.payment_method || "Cash"),'],
]);

// Arabic month names must not be cut to 3 letters in the charts
edit("components/customer/OverviewCards.tsx", [
  ["<span>{month.slice(0, 3)}</span>", '<span>{/^[A-Za-z]/.test(month) ? month.slice(0, 3) : month.replace(/\\s*\\d{4}$/, "")}</span>'],
]);
edit("app/customer/consumption/page.tsx", [
  ["<span>{month.slice(0, 3)} {month.slice(-2)}</span>", "<span>{/^[A-Za-z]/.test(month) ? `${month.slice(0, 3)} ${month.slice(-2)}` : month}</span>"],
]);

// reload server text when the language button is pressed
edit("components/customer/HeaderActions.tsx", [
  ['onClick={() => setLang(lang === "ar" ? "en" : "ar")}', 'onClick={() => { setLang(lang === "ar" ? "en" : "ar"); router.refresh(); }}'],
]);