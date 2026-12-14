import T from "@/components/customer/T";
import { Suspense } from "react";
import "@/components/customer/insights.css";
import EmptyState from "@/components/customer/EmptyState";
import TodayDate from "@/components/customer/TodayDate";
import { getCurrentCustomer, getCustomerBillingData } from "@/lib/customer";

export const instant = false;

const banner = [
  "linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.6) 45%, rgba(255,255,255,0) 100%)",
  "url('/hero.svg')",
  "linear-gradient(135deg, #dbeafe, #bfdbfe 55%, #93c5fd)",
].join(", ");

export default async function ConsumptionPage() {
  const { customer, error } = await getCurrentCustomer();
  if (!customer) return <EmptyState error={error} />;
  const { bills, meterReadings } = await getCustomerBillingData(customer.id);

  // Bills arrive newest first. Add up bills of the same month.
  const totals = new Map<string, number>();
  for (const b of bills) {
    totals.set(b.billingMonthLabel, (totals.get(b.billingMonthLabel) ?? 0) + b.consumptionKwh);
  }
  const months = [...totals].slice(0, 12).reverse();
  const values = months.map(([, kwh]) => kwh);
  const max = Math.max(...values, 1);
  const total = values.reduce((a, v) => a + v, 0);
  const latest = values.at(-1) ?? 0;
  const previous = values.at(-2);
  const allKwh = bills.reduce((a, b) => a + b.consumptionKwh, 0);
  const allUsd = bills.reduce((a, b) => a + b.amountUsd, 0);
  const reading = meterReadings[0];

  const cards = [
    [<T s="Latest billed month" />, `${latest.toFixed(1)} kWh`,
      previous === undefined ? "No earlier month to compare"
        : `${latest >= previous ? "Up" : "Down"} ${Math.abs(latest - previous).toFixed(1)} kWh from the month before`],
    [<T s="Monthly average" />, `${(total / (values.length || 1)).toFixed(1)} kWh`, `Over ${values.length} billed months`],
    [<T s="Highest month" />, `${Math.max(0, ...values).toFixed(1)} kWh`, months.find(([, v]) => v === Math.max(...values))?.[0] ?? ""],
    [<T s="Total usage shown" />, `${total.toFixed(1)} kWh`, <T s="Last 12 billed months at most" />],
    [<T s="Average cost per kWh" />, `USD ${allKwh ? (allUsd / allKwh).toFixed(2) : "0.00"}`, <T s="All bills, fees included" />],
    [<T s="Last meter reading" />, reading ? `${reading.readingValue.toLocaleString("en-US")} kWh` : "None",
      reading ? `${reading.readingDateFormatted} by ${reading.readByName}` : ""],
  ];

  return (
    <>
      <section className="cx-banner" style={{ backgroundImage: banner }}>
        <h1 className="cx-title"><T s="Your consumption" /></h1>
        <p className="cx-sub"><T s="Follow your electricity usage month by month" /></p>
        <Suspense fallback={null}>
          <TodayDate />
        </Suspense>
      </section>

      <div className="ins">
        {bills.length === 0 ? (
          <div className="ins-card"><T s="Your consumption will appear after your first bill." /></div>
        ) : (
          <>
            <div className="ins-grid">
              {cards.map(([label, value, note], i) => (
                <div key={i} className={i === 0 ? "ins-card main" : "ins-card"}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                  <small>{note}</small>
                </div>
              ))}
            </div>

            <div className="ins-card">
              <h2><T s="Billed usage by month (kWh)" /></h2>
              <div className="ins-bars">
                {months.map(([month, kwh]) => (
                  <div key={month} className="ins-bar" title={`${month}: ${kwh.toFixed(1)} kWh`}>
                    <span>{kwh.toFixed(0)}</span>
                    <i style={{ height: `${(kwh / max) * 70}%` }} />
                    <span>{/^[A-Za-z]/.test(month) ? `${month.slice(0, 3)} ${month.slice(-2)}` : month}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="ins-card ins-scroll">
              <h2><T s="Details by bill" /></h2>
              <table className="ins-table">
                <thead>
                  <tr>
                    {["Month", "Previous", "Current", "Usage", "Price per kWh", "Amount", "Status"].map((h) => (<th key={h}><T s={h} /></th>))}
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id}>
                      <td>{b.billingMonthLabel}</td>
                      <td>{b.previousReading.toLocaleString("en-US")}</td>
                      <td>{b.currentReading.toLocaleString("en-US")}</td>
                      <td>{b.consumptionKwh.toFixed(1)} kWh</td>
                      <td>USD {b.pricePerKwhSnapshot.toFixed(2)}</td>
                      <td>USD {b.amountUsd.toFixed(2)}</td>
                      <td>
                        <span className={b.billStatus === "PAID" ? "ins-pill paid" : "ins-pill"}>
                          <T s={b.billStatus.replace("_", " ")} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}