"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Users,
  FileText,
  CheckCircle2,
  Wallet,
  ReceiptText,
  Search,
  UserRound,
  Banknote,
  Check,
} from "lucide-react";

import "./collections.css";

type Bill = {
  billId: string;
  customerName: string;
  area: string;
  meterNumber: string | null;
  amount: number;
  paidAmount: number;
  remaining: number;
  status: "Paid" | "Unpaid" | "Partially Paid";
  issueDate: string;
  dueDate: string;
};

type ApiError = {
  error?: string;
  message?: string;
};

async function readApiResponse(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text.trim()) {
    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return {};
  }

  let result: unknown;

  try {
    result = JSON.parse(text);
  } catch {
    console.error("API response is not JSON:", text);

    throw new Error(
      `API returned HTML or invalid JSON. Status: ${response.status}. Check your API route.`
    );
  }

  if (!response.ok) {
    const apiError = result as ApiError;

    throw new Error(
      apiError.error ||
        apiError.message ||
        `Server error: ${response.status}`
    );
  }

  return result;
}

export default function CollectionsPage() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [selected, setSelected] = useState<Bill | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Status");
  const [payment, setPayment] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [today, setToday] = useState("");

  // =========================
  // LOAD BILLS
  // =========================

  async function loadBills() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/worker/collections",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result = await readApiResponse(response);

      if (!Array.isArray(result)) {
        console.error("Invalid bills response:", result);

        throw new Error(
          "Invalid bills data received from server."
        );
      }

      const data = result as Bill[];

      setBills(data);

      setSelected((current) => {
        if (current) {
          return (
            data.find(
              (bill) => bill.billId === current.billId
            ) ?? null
          );
        }

        return (
          data.find(
            (bill) => bill.status !== "Paid"
          ) ??
          data[0] ??
          null
        );
      });
    } catch (err) {
      console.error("Collections loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load collections."
      );
    } finally {
      setLoading(false);
    }
  }

  // =========================
  // INITIAL LOAD
  // =========================

  useEffect(() => {
    void loadBills();
  }, []);

  // =========================
  // TODAY DATE
  // =========================

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
  }, []);

  // =========================
  // SEARCH & FILTER
  // =========================

  const filteredBills = useMemo(() => {
    return bills.filter((bill) => {
      const query = search.toLowerCase().trim();

      const matchesSearch =
        bill.customerName.toLowerCase().includes(query) ||
        (bill.meterNumber ?? "")
          .toLowerCase()
          .includes(query) ||
        bill.area.toLowerCase().includes(query);

      const matchesFilter =
        filter === "All Status" ||
        bill.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [bills, search, filter]);

  // =========================
  // STATISTICS
  // =========================

  const totalCollected = bills.reduce(
    (sum, bill) => sum + bill.paidAmount,
    0
  );

  const pendingBills = bills.filter(
    (bill) => bill.status !== "Paid"
  ).length;

  const paidBills = bills.filter(
    (bill) => bill.status === "Paid"
  ).length;

  // =========================
  // SELECT BILL
  // =========================

  function selectBill(bill: Bill) {
    setSelected(bill);
    setPayment("");
    setError("");
  }

  // =========================
  // CONFIRM PAYMENT
  // =========================

  async function confirmPayment() {
    if (!selected) {
      setError("Please select a bill first.");
      return;
    }

    const paymentAmount = Number(payment);

    if (
      !payment.trim() ||
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0
    ) {
      setError("Please enter a valid payment amount.");
      return;
    }

    if (
      Math.round(paymentAmount * 100) !==
      Math.round(selected.remaining * 100)
    ) {
      setError(
        "Please enter the full remaining bill amount."
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(
        "/api/worker/collections",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            billId: selected.billId,
            amount: paymentAmount,
          }),
        }
      );

      await readApiResponse(response);

      setPayment("");
      setSelected(null);

      await loadBills();

    } catch (err) {
      console.error("Payment error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Could not record payment."
      );
    } finally {
      setSaving(false);
    }
  }

  // =========================
  // PAGE
  // =========================

  return (
    <main className="dashboard-content collections-page">

      {/* HEADER */}

      <header className="welcome-banner collections-banner">

        <div>
          <h1>Collections</h1>

          <p className="banner-subtitle">
            Track payments and record collections
          </p>
        </div>

        <div className="date-badge">
          <CalendarDays size={17} />
          {today}
        </div>

      </header>

      {/* STATISTICS */}

      <section className="collections-stats">

        <div className="dashboard-card collection-stat">

          <div className="collection-stat-icon blue">
            <Users />
          </div>

          <div>
            <h2>{bills.length}</h2>
            <p>Total Bills</p>
          </div>

        </div>

        <div className="dashboard-card collection-stat">

          <div className="collection-stat-icon sky">
            <FileText />
          </div>

          <div>
            <h2>{pendingBills}</h2>
            <p>Pending Bills</p>
          </div>

        </div>

        <div className="dashboard-card collection-stat">

          <div className="collection-stat-icon green">
            <CheckCircle2 />
          </div>

          <div>
            <h2>{paidBills}</h2>
            <p>Paid Bills</p>
          </div>

        </div>

        <div className="dashboard-card collection-stat">

          <div className="collection-stat-icon blue">
            <Wallet />
          </div>

          <div>
            <h2>${totalCollected.toFixed(2)}</h2>
            <p>Total Collected</p>
          </div>

        </div>

      </section>

      {/* ERROR */}

      {error && (
        <div className="collections-error">
          {error}
        </div>
      )}

      {/* MAIN GRID */}

      <section className="collections-grid">

        {/* BILLS TABLE */}

        <div className="dashboard-card bills-card">

          <div className="collections-card-header">

            <h2>
              <ReceiptText />
              Customers’ Bills
            </h2>

            <div className="collections-controls">

              <div className="collections-search">
                <Search size={16} />

                <input
                  type="search"
                  placeholder="Search by name or meter..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                />
              </div>

              <select
                value={filter}
                onChange={(e) =>
                  setFilter(e.target.value)
                }
              >
                <option>All Status</option>
                <option>Paid</option>
                <option>Unpaid</option>
                <option>Partially Paid</option>
              </select>

            </div>

          </div>

          {/* TABLE */}

          <div className="collections-table-wrapper">

            <table className="collections-table">

              <thead>
                <tr>
                  <th>Customer Name</th>
                  <th>Area</th>
                  <th>Meter ID</th>
                  <th>Bill Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (

                  <tr>
                    <td colSpan={6} className="empty-bills">
                      Loading bills...
                    </td>
                  </tr>

                ) : filteredBills.length === 0 ? (

                  <tr>
                    <td colSpan={6} className="empty-bills">
                      No bills found.
                    </td>
                  </tr>

                ) : (

                  filteredBills.map((bill) => (

                    <tr key={bill.billId}>

                      <td>{bill.customerName}</td>

                      <td>{bill.area}</td>

                      <td>
                        {bill.meterNumber ?? "—"}
                      </td>

                      <td>
                        ${bill.amount.toFixed(2)}
                      </td>

                      <td>
                        <span
                          className={`bill-status ${bill.status
                            .toLowerCase()
                            .replaceAll(" ", "-")}`}
                        >
                          {bill.status}
                        </span>
                      </td>

                      <td>
                        <button
                          className="bill-view-btn"
                          onClick={() => selectBill(bill)}
                        >
                          View
                        </button>
                      </td>

                    </tr>

                  ))

                )}

              </tbody>

            </table>

          </div>

          {/* PAGINATION */}

          <div className="collections-pagination">

            <span>
              Showing {filteredBills.length} of {bills.length} bills
            </span>

            <button
              onClick={() => void loadBills()}
              disabled={loading}
            >
              Refresh
            </button>

          </div>

        </div>

        {/* PAYMENT CARD */}

        <div className="dashboard-card payment-card">

          <h2>
            <Wallet />
            Record Payment
          </h2>

          {selected ? (

            <>

              {/* CUSTOMER INFO */}

              <div className="selected-customer">

                <div className="customer-person-icon">
                  <UserRound />
                </div>

                <div>

                  <strong>
                    {selected.customerName}
                  </strong>

                  <p>
                    Meter ID: {selected.meterNumber ?? "—"}
                    {" | "}
                    Area: {selected.area}
                  </p>

                </div>

              </div>

              {/* PAYMENT SUMMARY */}

              <div className="payment-summary">

                <div>
                  <span>Bill Amount</span>

                  <strong>
                    ${selected.amount.toFixed(2)}
                  </strong>
                </div>

                <div>
                  <span>Paid Amount</span>

                  <strong>
                    ${selected.paidAmount.toFixed(2)}
                  </strong>
                </div>

                <div>
                  <span>Remaining</span>

                  <strong className="remaining-amount">
                    ${selected.remaining.toFixed(2)}
                  </strong>
                </div>

              </div>

              {/* PAYMENT FORM */}

              {selected.status !== "Paid" ? (

                <>

                  <label className="payment-label">
                    Payment Amount <span>*</span>
                  </label>

                  <div className="payment-input">

                    <span>$</span>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      max={selected.remaining}
                      placeholder="Enter amount..."
                      value={payment}
                      onChange={(e) =>
                        setPayment(e.target.value)
                      }
                    />

                  </div>

                  <label className="payment-label">
                    Payment Method
                  </label>

                  <div className="payment-methods">

                    <button
                      className="selected"
                      type="button"
                      disabled
                    >
                      <Banknote size={16} />
                      Cash
                    </button>

                  </div>

                  <button
                    className="confirm-payment-btn"
                    onClick={confirmPayment}
                    disabled={saving || loading}
                  >
                    {saving
                      ? "Saving..."
                      : (
                        <>
                          <Check size={16} />
                          Confirm Payment
                        </>
                      )}
                  </button>

                </>

              ) : (

                <p className="payment-complete">
                  <CheckCircle2 size={17} />
                  This bill has been fully paid.
                </p>

              )}

            </>

          ) : (

            <p className="empty-bills">
              Select a bill to view its payment details.
            </p>

          )}

        </div>

      </section>

    </main>
  );
}
