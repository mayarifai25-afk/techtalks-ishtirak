import { db } from "../../Lib-temp/db";
import { users, workers } from "../../drizzle/schema";
import { and, eq } from "drizzle-orm";
import { Suspense } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import Sidebar from "../components/Sidebar";
import "../components/Sidebar.css";

import {
  Phone,
  Mail,
  CalendarDays,
  UserRound,
  Briefcase,
} from "lucide-react";

import "./Profile.css";

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "Not provided";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export default function ProfilePage() {
  return (
    <div className="worker-layout">
      <Sidebar />

      <div className="worker-main">
        <Suspense fallback={<div>Loading profile...</div>}>
          <ProfileContent />
        </Suspense>
      </div>
    </div>
  );
}

async function ProfileContent() {
  // GET LOGGED-IN USER SESSION
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session || session.user.role !== "WORKER") {
    return (
      <div className="profile-page">
        <h1>Unauthorized access.</h1>
      </div>
    );
  }

  // GET WORKER INFORMATION USING LOGGED-IN USER ID
  const profiles = await db
    .select({
      fullName: users.fullName,
      phone: users.phone,
      email: users.email,
      role: users.role,
      accountStatus: users.accountStatus,
      createdAt: users.createdAt,

      workerId: workers.id,
      userId: workers.userId,
      hireDate: workers.hireDate,
      jobTitle: workers.jobTitle,
    })
    .from(users)
    .innerJoin(workers, eq(users.id, workers.userId))
    .where(
      and(
        eq(users.id, session.user.id),
        eq(users.role, "WORKER")
      )
    );

  const worker = profiles[0];

  if (!worker) {
    return (
      <div className="profile-page">
        <h1>No worker profile found.</h1>
      </div>
    );
  }

  const isActive = String(worker.accountStatus).toLowerCase() === "active";

  return (
    <div className="profile-page">
      {/* ===== HEADER ===== */}
      <div className="profile-header prof-enter" style={{ animationDelay: "0ms" }}>
        <div>
          <h1>My Profile</h1>
          <p>Manage your personal information</p>
        </div>
      </div>

      {/* ===== TOP CARD ===== */}
      <div
        className="profile-page-card profile-hero prof-enter"
        style={{ animationDelay: "150ms" }}
      >
        <div className="profile-banner">
          <div className="profile-page-avatar">
            <UserRound size={48} fill="currentColor" strokeWidth={0} />
          </div>

          <div className="profile-heading">
            <h2>{worker.fullName}</h2>
            <span className="role-badge">
              <UserRound size={18} fill="currentColor" />
              {worker.jobTitle || "Worker"}
            </span>
            <p className="profile-bio">Committed to delivering the best service</p>
          </div>

          <div className="profile-page-contact">
            <div className="contact-row">
              <Phone size={22} fill="currentColor" />
              <span>{worker.phone}</span>
            </div>
            <div className="contact-row">
              <Mail size={22} fill="currentColor" stroke="white" />
              <span>{worker.email || "Not provided"}</span>
            </div>
            <div className="contact-row">
              <CalendarDays size={22} />
              <span>Joined on: {formatDate(worker.hireDate)}</span>
            </div>
          </div>

          <div className="profile-actions">
            <span
              className={`profile-status ${
                isActive ? "status-active" : "status-inactive"
              }`}
            >
              {worker.accountStatus}
            </span>
          </div>
        </div>
      </div>

      {/* ===== ACCOUNT INFORMATION ===== */}
      <div
        className="profile-page-card prof-enter"
        style={{ animationDelay: "300ms" }}
      >
        <div className="profile-account-details">
          <h3>
            <UserRound size={26} fill="currentColor" />
            Account Information
          </h3>

          <div className="profile-grid">
            <div className="profile-field">
              <span>Full Name:</span>
              <strong>{worker.fullName}</strong>
            </div>

            <div className="profile-field">
              <span>Email:</span>
              <strong>{worker.email || "Not provided"}</strong>
            </div>

            <div className="profile-field">
              <span>Phone:</span>
              <strong>{worker.phone}</strong>
            </div>

            <div className="profile-field">
              <span>Role:</span>
              <strong>
                <em className="role-badge small">
                  <Briefcase size={16} fill="currentColor" />
                  {worker.role}
                </em>
              </strong>
            </div>

            <div className="profile-field">
              <span>Job Title:</span>
              <strong>{worker.jobTitle || "Not provided"}</strong>
            </div>

            <div className="profile-field">
              <span>Employee ID:</span>
              <strong>{worker.workerId}</strong>
            </div>

            <div className="profile-field">
              <span>Join Date:</span>
              <strong>{formatDate(worker.hireDate)}</strong>
            </div>

            <div className="profile-field">
              <span>Account Created:</span>
              <strong>{formatDate(worker.createdAt)}</strong>
            </div>
          </div>

          {/* ID card illustration */}
          <svg
            className="profile-illustration"
            viewBox="0 0 200 180"
            fill="none"
            aria-hidden="true"
          >
            <rect x="52" y="6" width="36" height="22" rx="8" fill="#93b8f5" />
            <rect x="62" y="12" width="16" height="9" rx="4" fill="#eaf1ff" />
            <rect x="10" y="22" width="150" height="110" rx="10" fill="#7fa8f0" />
            <rect x="18" y="42" width="134" height="82" rx="6" fill="#eaf1ff" />
            <circle cx="52" cy="68" r="12" fill="#4f86e8" />
            <path d="M30 108 C30 92 42 86 52 86 C62 86 74 92 74 108 Z" fill="#4f86e8" />
            <rect x="88" y="62" width="50" height="6" rx="3" fill="#b9d0f7" />
            <rect x="88" y="76" width="50" height="6" rx="3" fill="#b9d0f7" />
            <rect x="88" y="90" width="32" height="6" rx="3" fill="#b9d0f7" />
            <circle cx="150" cy="122" r="22" fill="#22b573" />
            <path
              d="M139 122 L147 130 L162 114"
              stroke="white"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}