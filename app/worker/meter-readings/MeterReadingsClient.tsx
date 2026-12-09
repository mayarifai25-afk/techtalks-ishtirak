"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  Upload,
  ArrowRight,
  CalendarDays,
  UserRound,
  Info,
  Zap,
  Trash2,
} from "lucide-react";
import { readMeterNumber } from "@/lib/meterOcr";
import "./MeterReadings.css";

type MeterOption = {
  id: string;
  meterNumber: string | null;
  meterStatus: string;
  previousReading: number;
};

type CustomerOption = {
  id: string;
  fullName: string;
  phone: string;
  area: string | null;
  meters: MeterOption[];
};

type RecentReadingItem = {
  id: string;
  customerName: string;
  meterNumber: string;
  readingValue: number;
  readingDate: string;
  status: string;
};

type StatsData = {
  totalCustomers: number;
  pendingReadings: number;
  completedReadings: number;
  readingsToVerify: number;
};

// Safe JSON parse: never throws if the server returns an empty/non-JSON body
async function safeJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

// A jump bigger than this (or bigger than the previous reading itself) is unusual.
// Keep it in sync with LARGE_JUMP_MIN in the API route.
const LARGE_JUMP_MIN = 3000;

type ReadingWarning = { reason: "lower" | "same" | "jump"; message: string };

function getReadingWarning(
  current: number,
  previous: number
): ReadingWarning | null {
  if (current < previous) {
    return {
      reason: "lower",
      message: `This is lower than the previous reading (${previous}). It will be sent for review.`,
    };
  }
  if (previous > 0 && current === previous) {
    return {
      reason: "same",
      message: `Same as the previous reading (${previous}), meaning no consumption. It will be sent for review.`,
    };
  }
  if (previous > 0 && current - previous > Math.max(LARGE_JUMP_MIN, previous)) {
    const diff = Number((current - previous).toFixed(2));
    return {
      reason: "jump",
      message: `This is ${diff} higher than the previous reading, which is unusual. Check the photo carefully. It will be sent for review.`,
    };
  }
  return null;
}

function flagMessage(reason?: string) {
  if (reason === "lower_than_previous")
    return "Reading saved and sent for review (lower than the previous reading).";
  if (reason === "same_as_previous")
    return "Reading saved and sent for review (same as the previous reading).";
  if (reason === "unusual_jump")
    return "Reading saved and sent for review (unusually large increase).";
  return "Reading saved and sent for review.";
}

export default function MeterReadingsClient() {
  const router = useRouter();

  const [stats, setStats] = useState<StatsData>({
    totalCustomers: 0,
    pendingReadings: 0,
    completedReadings: 0,
    readingsToVerify: 0,
  });
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [recentReadings, setRecentReadings] = useState<RecentReadingItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedMeterId, setSelectedMeterId] = useState("");
  const [currentReading, setCurrentReading] = useState("");
  const [readingDate, setReadingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [confirmed, setConfirmed] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrDetected, setOcrDetected] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function loadData(keepSelection = true) {
    setLoading(true);
    try {
      const res = await fetch("/api/worker/meter-readings", {
        cache: "no-store",
        credentials: "include",
      });

      // Session expired / not logged in -> go to login
      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Failed to load data");

      setStats(data.stats);
      setCustomers(data.customers ?? []);
      setRecentReadings(data.recentReadings ?? []);

      const firstWithMeter = (data.customers as CustomerOption[])?.find(
        (c) => c.meters.length > 0
      );

      if (!keepSelection || !selectedCustomerId) {
        if (firstWithMeter) {
          setSelectedCustomerId(firstWithMeter.id);
          setSelectedMeterId(firstWithMeter.meters[0].id);
        } else if (data.customers?.[0]) {
          setSelectedCustomerId(data.customers[0].id);
          setSelectedMeterId("");
        }
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error loading data",
      });
    } finally {
      // Always stop loading, even on error or redirect
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Any change to the number or meter means the worker must confirm again
  useEffect(() => {
    setConfirmed(false);
  }, [currentReading, selectedMeterId]);

  // Free the preview URL when the component unmounts
  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const selectedMeter = useMemo(
    () =>
      selectedCustomer?.meters.find((m) => m.id === selectedMeterId) ?? null,
    [selectedCustomer, selectedMeterId]
  );

  function handleCustomerChange(customerId: string) {
    setSelectedCustomerId(customerId);
    setFeedback(null);
    const cust = customers.find((c) => c.id === customerId);
    setSelectedMeterId(cust?.meters[0]?.id ?? "");
  }

  async function runOcrOnPhoto(file: File) {
    setOcrLoading(true);
    setOcrDetected(null);
    try {
      const result = await readMeterNumber(
        file,
        selectedMeter?.previousReading
      );

      if (result.value !== null) {
        setOcrDetected(result.value);
        setCurrentReading(String(result.value));
      } else {
        setFeedback({
          type: "error",
          message:
            "Could not clearly read the number from the photo. Please enter it manually.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Error reading meter photo.",
      });
    } finally {
      setOcrLoading(false);
    }
  }

  function handlePhotoChange(file: File | null) {
    setFeedback(null);
    setOcrDetected(null);
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
      setPhotoPreview(null);
    }
    setPhotoFile(file);
    if (file) {
      setPhotoPreview(URL.createObjectURL(file));
      void runOcrOnPhoto(file);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!selectedMeterId) {
      setFeedback({
        type: "error",
        message: "Selected customer has no assigned meter.",
      });
      return;
    }

    if (!photoFile) {
      setFeedback({
        type: "error",
        message: "Please upload a meter photo (JPG or PNG).",
      });
      return;
    }

    if (warning && !confirmed) {
      setFeedback({
        type: "error",
        message:
          "Please confirm that you checked the photo and the number is correct.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("meterId", selectedMeterId);
      formData.append("readingValue", currentReading);
      formData.append("readingDate", readingDate);
      formData.append("photo", photoFile);

      const res = await fetch("/api/worker/meter-readings", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Failed to save reading");

      setCurrentReading("");
      setOcrDetected(null);
      handlePhotoChange(null);
      setFeedback({
        type: "success",
        message:
          data.reading?.status === "FLAGGED"
            ? flagMessage(data.flagReason)
            : "Meter reading saved successfully.",
      });

      await loadData(true);
      router.refresh(); // refresh server components (dashboard counts, etc.)
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error saving reading",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const prevVal = selectedMeter ? selectedMeter.previousReading : 0;
  const parsedCurrent = Number(currentReading);
  const hasCurrent =
    currentReading.trim() !== "" && !Number.isNaN(parsedCurrent);
  const warning = hasCurrent ? getReadingWarning(parsedCurrent, prevVal) : null;
  const previewStatus = !hasCurrent ? "Ready" : warning ? "Flagged" : "Verified";

  const statCards = [
    {
      label: "Total Customers",
      value: stats.totalCustomers,
      icon: Users,
      cls: "mr-stat-blue",
    },
    {
      label: "Pending Readings",
      value: stats.pendingReadings,
      icon: Clock,
      cls: "mr-stat-sky",
    },
    {
      label: "Completed Readings",
      value: stats.completedReadings,
      icon: CheckCircle2,
      cls: "mr-stat-mint",
    },
    {
      label: "Readings to Verify",
      value: stats.readingsToVerify,
      icon: AlertTriangle,
      cls: "mr-stat-amber",
    },
  ];

  function formatStatusLabel(status: string) {
    if (status === "FLAGGED") return "Pending";
    if (status === "REJECTED") return "Rejected";
    return "Verified";
  }

  function formatStatusClass(status: string) {
    if (status === "FLAGGED") return "mr-status-pending";
    if (status === "REJECTED") return "mr-status-rejected";
    return "mr-status-verified";
  }

  return (
    <main className="mr-page">
      {/* Header Banner */}
      <section className="mr-banner">
        <div>
          <h1 className="mr-banner-title">Meter Readings</h1>
          <p className="mr-banner-subtitle">
            Capture and manage meter readings
          </p>
        </div>

        <div className="mr-date-pill">
          <CalendarDays size={15} />
          <span>
            {new Date().toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
      </section>

      {/* 4 Stat Cards */}
      <section className="mr-stats-grid">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`mr-stat-card ${card.cls}`}>
              <div className="mr-stat-left">
                <div className="mr-stat-icon">
                  <Icon size={21} />
                </div>
                <div>
                  <div className="mr-stat-value">
                    {loading ? "—" : card.value}
                  </div>
                  <div className="mr-stat-label">{card.label}</div>
                </div>
              </div>
              <ArrowRight size={16} className="mr-stat-arrow" />
            </div>
          );
        })}
      </section>

      {/* Main Grid: Add Meter Reading + Recent Readings */}
      <section className="mr-main-grid">
        {/* Left: Add Meter Reading */}
        <form onSubmit={handleSubmit} className="mr-panel">
          <div className="mr-panel-header">
            <h2 className="mr-panel-title">
              <Camera size={19} className="mr-panel-title-icon" />
              Add Meter Reading
            </h2>
          </div>

          {feedback && (
            <div
              className={`mr-alert ${
                feedback.type === "success"
                  ? "mr-alert-success"
                  : "mr-alert-error"
              }`}
            >
              {feedback.message}
            </div>
          )}

          <div className="mr-form-grid">
            <div className="mr-field">
              <label className="mr-label">Select Customer</label>
              <div className="mr-input-wrap">
                <UserRound size={15} className="mr-input-icon-left" />
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="mr-select has-left-icon"
                >
                  {customers.length === 0 && (
                    <option value="">No customers available</option>
                  )}
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mr-field">
              <label className="mr-label">Meter ID</label>
              <div className="mr-input-wrap">
                {selectedCustomer && selectedCustomer.meters.length > 1 ? (
                  <select
                    value={selectedMeterId}
                    onChange={(e) => setSelectedMeterId(e.target.value)}
                    className="mr-select"
                  >
                    {selectedCustomer.meters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.meterNumber || m.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={
                      selectedMeter
                        ? selectedMeter.meterNumber ||
                          selectedMeter.id.slice(0, 8)
                        : "No meter assigned"
                    }
                    className="mr-input"
                  />
                )}
                <Info size={15} className="mr-input-icon-right" />
              </div>
            </div>

            <div className="mr-field">
              <label className="mr-label">Previous Reading</label>
              <div className="mr-input-wrap">
                <input
                  type="text"
                  readOnly
                  value={prevVal}
                  className="mr-input"
                />
                <Zap size={14} className="mr-input-icon-right" />
              </div>
            </div>

            <div className="mr-field">
              <label className="mr-label">Current Reading</label>
              <div className="mr-input-wrap">
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  placeholder={
                    ocrLoading ? "Reading from photo..." : "Enter reading..."
                  }
                  value={currentReading}
                  onChange={(e) => setCurrentReading(e.target.value)}
                  className="mr-input"
                />
                <Zap size={14} className="mr-input-icon-right" />
              </div>
              {ocrLoading && (
                <span style={{ fontSize: 12 }}>
                  Reading digits from photo...
                </span>
              )}
              {!ocrLoading && ocrDetected !== null && (
                <span style={{ fontSize: 12 }}>
                  OCR detected: <strong>{ocrDetected}</strong> — check it
                  matches the photo (editable)
                </span>
              )}
            </div>

            <div className="mr-field" style={{ gridColumn: "1 / -1" }}>
              <label className="mr-label">Reading Date</label>
              <input
                type="date"
                required
                value={readingDate}
                onChange={(e) => setReadingDate(e.target.value)}
                className="mr-input"
              />
            </div>
          </div>

          {warning && (
            <div
              role="alert"
              style={{
                margin: "4px 0 14px",
                padding: "12px 14px",
                borderRadius: 12,
                background: "#fff8e6",
                border: "1px solid #f3d27a",
                color: "#7a5300",
                fontSize: 13,
              }}
            >
              <p style={{ margin: 0, fontWeight: 600 }}>{warning.message}</p>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 10,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I checked the photo and the number is correct
              </label>
            </div>
          )}

          {/* Photo Dropzone + Image Preview + Reading Summary */}
          <div className="mr-photo-row">
            <label className="mr-dropzone">
              <Upload size={20} color="#1557c0" />
              <span className="mr-dropzone-title">Upload Meter Photo</span>
              <span className="mr-dropzone-sub">
                or drag and drop
                <br />
                (JPG, PNG)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                style={{ display: "none" }}
                onChange={(e) => {
                  handlePhotoChange(e.target.files?.[0] ?? null);
                  e.target.value = ""; // allows picking the same file again
                }}
              />
            </label>

            <div className="mr-preview-box">
              {photoPreview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreview}
                    alt="Meter preview"
                    className="mr-preview-img"
                  />
                  <button
                    type="button"
                    onClick={() => handlePhotoChange(null)}
                    className="mr-preview-clear"
                    aria-label="Remove photo"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              ) : (
                <span className="mr-preview-placeholder">No photo selected</span>
              )}
            </div>

            <div className="mr-reading-box">
              <span className="mr-reading-tag">
                <CheckCircle2 size={12} />
                Reading Value
              </span>
              <div className="mr-reading-val">
                {hasCurrent ? parsedCurrent : "—"}
              </div>
              <span
                className={`mr-reading-badge ${
                  previewStatus === "Flagged" ? "mr-badge-warn" : "mr-badge-ok"
                }`}
              >
                <CheckCircle2 size={11} />
                {previewStatus}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              submitting || ocrLoading || !selectedMeterId || (!!warning && !confirmed)
            }
            className="mr-submit-btn"
          >
            <CheckCircle2 size={17} />
            {submitting ? "Saving Reading..." : "Save Reading"}
          </button>
        </form>

        {/* Right: Recent Readings */}
        <div className="mr-panel">
          <div className="mr-panel-header">
            <h2 className="mr-panel-title">Recent Readings</h2>
            <Link href="/worker/meter-readings" className="mr-view-all">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          {loading ? (
            <p className="mr-empty">Loading recent readings...</p>
          ) : recentReadings.length === 0 ? (
            <p className="mr-empty">No meter readings recorded yet.</p>
          ) : (
            <div className="mr-table-wrap">
              <table className="mr-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Meter ID</th>
                    <th>Reading</th>
                    <th>Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentReadings.map((row) => (
                    <tr key={row.id}>
                      <td className="mr-cust-name">{row.customerName}</td>
                      <td className="mr-meter-code">{row.meterNumber}</td>
                      <td className="mr-reading-num">{row.readingValue}</td>
                      <td className="mr-date-text">{row.readingDate}</td>
                      <td>
                        <span
                          className={`mr-status-pill ${formatStatusClass(
                            row.status
                          )}`}
                        >
                          {row.status === "FLAGGED" ? (
                            <Clock size={12} />
                          ) : (
                            <CheckCircle2 size={12} />
                          )}
                          {formatStatusLabel(row.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}