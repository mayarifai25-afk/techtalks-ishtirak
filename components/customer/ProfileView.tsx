"use client";

import { useEffect, useState } from "react";
import T from "@/components/customer/T";
import ProfileForm from "@/components/customer/ProfileForm";

type ProfileViewProps = {
  id: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  area?: string | null;
  registrationDate?: string | null;
  customerStatus?: string | null;
  avatarInitials: string;
};

export default function ProfileView({
  id,
  fullName,
  phone,
  email,
  address,
  area,
  registrationDate,
  customerStatus,
  avatarInitials,
}: ProfileViewProps) {
  const [editing, setEditing] = useState(false);

  const statusLabel = customerStatus ?? "UNKNOWN";
  const isActive = customerStatus === "ACTIVE";

  useEffect(() => {
    if (!editing) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditing(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [editing]);

  return (
    <section className="cx-profile" aria-label="My Profile">
      {/* Top Horizontal Hero Card */}
      <div className="cx-panel cx-hero-card">
        <div className="cx-avatar-wrap">
          <div className="cx-avatar-circle" aria-hidden="true">
            {avatarInitials}
          </div>

          <button
            type="button"
            className="cx-avatar-btn"
            onClick={() => setEditing(true)}
            title="Edit profile"
            aria-label="Edit profile"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </button>
        </div>

        <div className="cx-identity-col">
          <h1 className="cx-hero-name">{fullName}</h1>

          <span className={`cx-role-badge ${isActive ? "is-active" : ""}`}>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <T s="Customer" /> · <T s={statusLabel} />
          </span>

          <p className="cx-hero-subtitle">
            <T s="Manage your personal information" />
          </p>
        </div>

        <div className="cx-quick-meta">
          {phone && (
            <div className="cx-meta-item">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span>{phone}</span>
            </div>
          )}

          {email && (
            <div className="cx-meta-item">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
              <span>{email}</span>
            </div>
          )}

          {registrationDate && (
            <div className="cx-meta-item">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>
                <T s="Joined on" />: {registrationDate}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="cx-edit-btn"
          onClick={() => setEditing(true)}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            <path d="m15 5 4 4" />
          </svg>
          <T s="Edit Profile" />
        </button>
      </div>

      {/* Bottom Account Information Card */}
      <div className="cx-panel cx-info-card">
        <div className="cx-section-head">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
          <h2>
            <T s="Account Information" />
          </h2>
        </div>

        <div className="cx-info-grid">
          <dl className="cx-kv-list">
            <div className="cx-kv-row">
              <dt>
                <T s="Full Name" />:
              </dt>
              <dd>{fullName}</dd>
            </div>

            <div className="cx-kv-row">
              <dt>
                <T s="Email" />:
              </dt>
              <dd>{email || "—"}</dd>
            </div>

            <div className="cx-kv-row">
              <dt>
                <T s="Phone" />:
              </dt>
              <dd>{phone || "—"}</dd>
            </div>

            <div className="cx-kv-row">
              <dt>
                <T s="Status" />:
              </dt>
              <dd>
                <span className="cx-inline-badge">
                  <T s={statusLabel} />
                </span>
              </dd>
            </div>

            <div className="cx-kv-row">
              <dt>
                <T s="Address" />:
              </dt>
              <dd>{address || "—"}</dd>
            </div>

            <div className="cx-kv-row">
              <dt>
                <T s="Area" />:
              </dt>
              <dd>{area || "—"}</dd>
            </div>

            {registrationDate && (
              <div className="cx-kv-row">
                <dt>
                  <T s="Join Date" />:
                </dt>
                <dd>{registrationDate}</dd>
              </div>
            )}
          </dl>

          <div className="cx-id-art" aria-hidden="true">
            <svg width="155" height="135" viewBox="0 0 180 160" fill="none">
              <rect x="22" y="24" width="118" height="112" rx="18" fill="#dbeafe" />
              <rect x="64" y="12" width="34" height="16" rx="6" fill="#93c5fd" />
              <circle cx="81" cy="68" r="17" fill="#60a5fa" />
              <path
                d="M52 108c0-14.5 13-25 29-25s29 10.5 29 25"
                fill="#60a5fa"
              />
              <line
                x1="106"
                y1="60"
                x2="128"
                y2="60"
                stroke="#93c5fd"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <line
                x1="106"
                y1="72"
                x2="124"
                y2="72"
                stroke="#93c5fd"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle cx="136" cy="118" r="22" fill="#10b981" />
              <path
                d="m127 118 6 6 11-12"
                stroke="#ffffff"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Centered Edit Profile Modal with 2-Column Horizontal Form */}
      {editing && (
        <div
          className="cx-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cx-edit-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditing(false);
            }
          }}
        >
          <div className="cx-modal-card">
            <div className="cx-modal-head">
              <h3 id="cx-edit-modal-title">
                <T s="Edit Profile" />
              </h3>

              <button
                type="button"
                className="cx-modal-close"
                onClick={() => setEditing(false)}
                aria-label="Close"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

<ProfileForm
  id={id}
  fullName={fullName}
  phone={phone ?? ""}
  email={email ?? null}
  address={address ?? null}
  area={area ?? null}
/>      
          </div>
        </div>
      )}
    </section>
  );
}