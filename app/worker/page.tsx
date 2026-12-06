import Link from "next/link";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  UserRound,
  Users,
  Phone,
  CalendarDays,
  MapPin,
  UserRoundCog,
  ArrowRight,
  ChartNoAxesColumnIncreasing,
} from "lucide-react";

import {
  FaUsers,
  FaGaugeHigh,
  FaCircleCheck,
  FaClipboardList,
} from "react-icons/fa6";

import { eq, count } from "drizzle-orm";

import { db } from "../../db";
import { users } from "../../db/schema";
import { workers } from "../../db/worker-table";
import { customers } from "../../db/customer-table";
import { auth } from "@/lib/auth";

import "./dashboard.css";

export default function Dashboard() {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-sm font-medium text-slate-600">
          Loading dashboard...
        </p>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  // GET LOGGED-IN USER SESSION (reads fresh cookies on every request)
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // No session -> send the user to login instead of showing an error
  if (!session) {
    redirect("/login");
  }

  

  // Role check (case-insensitive, so "worker" and "WORKER" both pass)
  if (String(session.user.role ?? "").toUpperCase() !== "WORKER") {
    return <p className="p-6 text-sm text-red-600">Unauthorized access.</p>;
  }

  // GET WORKER PROFILE
  const [profile] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      phone: users.phone,
      role: users.role,
      hireDate: workers.hireDate,
    })
    .from(users)
    .innerJoin(workers, eq(users.id, workers.userId))
    .where(eq(users.id, session.user.id));

  if (!profile) {
    return <p className="p-6 text-sm text-slate-600">Worker profile not found.</p>;
  }

  // TOTAL CUSTOMERS + NEW CUSTOMERS (run in parallel)
  const [[totalCustomers], newCustomers] = await Promise.all([
    db.select({ value: count() }).from(customers),
    db
      .select({
        id: customers.id,
        name: customers.fullName,
        area: customers.address,
      })
      .from(customers)
      .limit(2),
  ]);

  // ACTIVE CUSTOMERS
  const activeCustomers = 0;

  // STATISTICS
  const statistics = [
    {
      title: "Total Customers",
      value: totalCustomers?.value ?? 0,
      icon: FaUsers,
      tileClass: "stat-tile-blue",
      iconClass: "stat-icon-blue",
    },
    {
      title: "Active Customers",
      value: activeCustomers,
      icon: FaGaugeHigh,
      tileClass: "stat-tile-sky",
      iconClass: "stat-icon-sky",
    },
    {
      title: "Pending Readings",
      value: 0,
      icon: FaCircleCheck,
      tileClass: "stat-tile-mint",
      iconClass: "stat-icon-mint",
    },
    {
      title: "Pending Collections",
      value: 0,
      icon: FaClipboardList,
      tileClass: "stat-tile-peach",
      iconClass: "stat-icon-peach",
    },
  ] as const;

  return (
    <main className="dashboard-content mx-auto w-full max-w-[1240px] min-w-0 space-y-5 px-4 pb-12 pt-5 sm:px-6 lg:px-8">
      {/* WELCOME BANNER */}
      <section
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(240, 247, 255, 0.92) 0%, rgba(240, 247, 255, 0.55) 42%, rgba(255, 255, 255, 0.08) 100%), url('/banner.png')",
          backgroundPosition: "center 55%",
          backgroundSize: "cover",
          animationDelay: "0ms",
        }}
        className="dashboard-enter welcome-banner relative flex min-h-[175px] flex-col justify-between gap-4 overflow-hidden rounded-2xl px-6 py-5 sm:min-h-[195px] sm:flex-row sm:items-start sm:px-8"
      >
        <div className="relative z-10">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            Welcome back, {profile.fullName.split(" ")[0]}! 👋
          </h1>

          <p className="banner-subtitle mt-1.5 text-sm font-medium sm:text-base">
            Here&apos;s an overview of your work today
          </p>
        </div>

        <div className="date-badge relative z-10 flex w-fit items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold">
          <CalendarDays size={15} className="text-blue-600" />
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

      {/* PROFILE + OVERVIEW */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(300px,0.9fr)_minmax(0,2.1fr)]">
        {/* PROFILE CARD */}
        <div
          style={{ animationDelay: "180ms" }}
          className="dashboard-enter dashboard-card flex flex-col justify-between p-6"
        >
          <div>
            <h2 className="mb-5 flex items-center gap-2 text-base font-extrabold">
              <UserRound size={19} className="text-blue-700" />
              Your Profile
            </h2>

            <div className="mb-5 flex items-center gap-4">
              <div className="dashboard-float profile-avatar flex h-20 w-20 shrink-0 items-center justify-center rounded-full">
                <UserRound size={44} fill="currentColor" strokeWidth={0} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-extrabold">
                  {profile.fullName}
                </h3>

                <p className="profile-role mt-0.5 text-xs">Worker</p>

                <div className="mt-2.5 flex flex-col gap-1.5 border-t border-slate-100 pt-2.5 text-slate-600">
                  <span className="flex items-center gap-2 text-xs font-medium">
                    <Phone size={13} className="profile-meta-icon shrink-0" />
                    {profile.phone}
                  </span>

                  <span className="flex items-center gap-2 text-xs font-medium">
                    <CalendarDays size={13} className="profile-meta-icon shrink-0" />
                    Joined:{" "}
                    {profile.hireDate
                      ? new Date(profile.hireDate).toLocaleDateString("en-US", {
                          month: "short",
                          year: "numeric",
                        })
                      : "Not available"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <Link
            href="/profile"
            className="profile-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold active:scale-[0.99]"
          >
            <UserRoundCog size={16} />
            View Full Profile
          </Link>
        </div>

        {/* OVERVIEW CARD */}
        <div
          style={{ animationDelay: "300ms" }}
          className="dashboard-enter dashboard-card p-6"
        >
          <h2 className="mb-5 flex items-center gap-2 text-base font-extrabold">
            <ChartNoAxesColumnIncreasing size={20} className="text-blue-700" />
            Your Overview
          </h2>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {statistics.map((item, index) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.title}
                  style={{
                    animationDelay: `${380 + index * 90}ms`,
                  }}
                  className={`dashboard-enter stat-tile ${item.tileClass} flex min-h-[155px] flex-col items-center justify-center gap-2.5 px-3 py-4 text-center sm:min-h-[175px]`}
                >
                  <div
                    className={`${item.iconClass} flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm`}
                  >
                    <Icon size={22} />
                  </div>

                  <h3 className="text-2xl font-extrabold tracking-tight">
                    {item.value}
                  </h3>

                  <p className="max-w-[125px] text-xs font-semibold leading-4">
                    {item.title}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* NEW CUSTOMERS */}
      <section
        style={{ animationDelay: "520ms" }}
        className="dashboard-enter dashboard-card p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Users size={20} className="text-blue-700" />
            New Customers
          </h2>

          <Link
            href="/customers"
            className="view-all-link flex shrink-0 items-center gap-1.5 text-xs font-bold transition-all duration-200 hover:gap-2"
          >
            View All
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {newCustomers.length === 0 ? (
            <p className="text-sm text-slate-500">No customers found.</p>
          ) : (
            newCustomers.map((customer, index) => (
              <div
                key={customer.id}
                style={{
                  animationDelay: `${600 + index * 100}ms`,
                }}
                className="dashboard-enter customer-item-card flex flex-wrap items-center justify-between gap-3.5 p-4 sm:flex-nowrap"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="customer-avatar flex h-12 w-12 shrink-0 items-center justify-center">
                    <UserRound size={24} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="customer-name truncate text-sm font-extrabold">
                      {customer.name}
                    </h3>

                    <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin size={13} className="shrink-0 text-blue-600" />
                      <span className="truncate">
                        {customer.area || "Not specified"}
                      </span>
                    </span>

                    <span className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <CalendarDays size={12} className="shrink-0 text-blue-500" />
                      Recently added
                    </span>
                  </div>
                </div>

                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end">
                  <span className="new-badge rounded-full px-3 py-0.5 text-[11px] font-bold">
                    New
                  </span>

                  <Link
                    href="/customers"
                    className="view-details-btn flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm active:scale-95"
                  >
                    View Details
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </main>
  );
}