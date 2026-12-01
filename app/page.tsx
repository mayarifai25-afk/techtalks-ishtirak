import Link from "next/link";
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

import { Suspense } from "react";
import { db } from "../Lib-temp/db";
import { users, workers, customers } from "../drizzle/schema";
import { eq, desc, count } from "drizzle-orm";

const RAZAN_ID = "9505b699-5f34-44ba-a69d-63f723cad3f5";

export default function Dashboard() {
  return (
    <Suspense fallback={<p className="p-6 text-blue-900">Loading dashboard...</p>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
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
    .where(eq(users.id, RAZAN_ID));

  if (!profile) {
    return <p className="p-6">Worker profile not found.</p>;
  }

  const [totalCustomers] = await db
    .select({ value: count() })
    .from(customers);

  const [activeCustomers] = await db
    .select({ value: count() })
    .from(customers)
    .where(eq(customers.customerStatus, "ACTIVE"));

  const newCustomers = await db
    .select({
      id: customers.id,
      name: customers.fullName,
      area: customers.area,
      date: customers.registrationDate,
    })
    .from(customers)
    .orderBy(desc(customers.registrationDate))
    .limit(2);

  const statistics = [
    {
      title: "Total Customers",
      value: totalCustomers.value,
      icon: FaUsers,
      color: "blue",
    },
    {
      title: "Active Customers",
      value: activeCustomers.value,
      icon: FaGaugeHigh,
      color: "green",
    },
    {
      title: "Pending Readings",
      value: "—",
      icon: FaCircleCheck,
      color: "purple",
    },
    {
      title: "Pending Collections",
      value: "—",
      icon: FaClipboardList,
      color: "orange",
    },
  ];

  const statColors = {
    blue: "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600",
    green: "bg-gradient-to-br from-green-50 to-green-100 text-green-600",
    purple: "bg-gradient-to-br from-indigo-50 to-blue-100 text-blue-600",
    orange: "bg-gradient-to-br from-orange-50 to-orange-100 text-orange-500",
  };

  return (
    <main className="w-full min-w-0 text-[#102e65]">

      {/* WELCOME BANNER */}
      <section
        className="mb-6 flex min-h-[160px] flex-col justify-between gap-5 rounded-[20px] bg-cover bg-center bg-no-repeat px-6 py-7 sm:px-10 md:flex-row md:items-center"
        style={{ backgroundImage: "url('/banner.png')" }}
      >
        <div>
          <h1 className="mb-2 text-2xl font-bold text-[#102e65] sm:text-3xl">
            Welcome back, {profile.fullName.split(" ")[0]}! 👋
          </h1>

          <p className="mt-3 text-base font-semibold text-[#102e65] sm:text-lg">
            Here's an overview of your work today
          </p>
        </div>

        <div className="flex w-fit items-center gap-3 whitespace-nowrap rounded-full bg-white px-4 py-3 text-sm font-bold text-[#102e65] shadow-md sm:px-5">
          <CalendarDays size={21} className="text-[#174b9b]" />

          <span>
            {new Date().toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
      </section>

      {/* PROFILE + OVERVIEW */}
      <section className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(300px,0.95fr)_minmax(0,2.2fr)]">

        {/* PROFILE CARD */}
        <div className="rounded-2xl border border-[#dce6f7] bg-white p-5 shadow-[0_4px_15px_rgba(20,60,120,0.08)]">

          <h2 className="mb-6 flex items-center gap-3 text-xl font-bold text-[#123b83]">
            <UserRound size={25} fill="currentColor" />
            Your Profile
          </h2>

          <div className="mb-5 flex items-center gap-4">

            <div className="flex h-[100px] w-[100px] shrink-0 items-center justify-center rounded-full bg-[#e3efff] text-[#174b9b] sm:h-[110px] sm:w-[110px]">
              <UserRound size={60} fill="currentColor" strokeWidth={0} />
            </div>

            <div className="min-w-0 flex-1">

              <h3 className="mb-1 truncate text-lg font-bold text-[#102e65]">
                {profile.fullName}
              </h3>

              <p className="mb-3 text-sm text-[#344d75]">
                Worker
              </p>

              <div className="flex flex-col gap-2 border-t border-[#d5deeb] pt-3">

                <span className="flex items-center gap-2 text-sm text-[#344d75]">
                  <Phone size={16} />
                  {profile.phone}
                </span>

                <span className="flex items-center gap-2 text-sm text-[#344d75]">
                  <CalendarDays size={16} />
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

          <Link
            href="/profile"
            className="flex min-h-[46px] w-full items-center justify-center gap-3 rounded-xl border-[1.5px] border-[#2864b5] text-sm font-semibold text-[#1752a0] transition hover:bg-blue-50"
          >
            <UserRoundCog size={18} />
            View Full Profile
          </Link>

        </div>

        {/* OVERVIEW CARD */}
        <div className="rounded-2xl border border-[#e5eaf2] bg-white p-5 shadow-[0_3px_12px_rgba(20,55,100,0.06)]">

          <h2 className="mb-6 flex items-center gap-3 text-xl font-bold text-[#123b80]">
            <ChartNoAxesColumnIncreasing size={25} />
            Your Overview
          </h2>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            {statistics.map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.title}
                  className={`flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-2xl border border-blue-100/70 px-2 py-5 text-center shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-md sm:min-h-[175px] ${statColors[item.color]}`}
                >
                  <Icon size={42} />

                  <h3 className="text-2xl font-extrabold text-[#102e65]">
                    {item.value}
                  </h3>

                  <p className="max-w-[140px] text-sm font-medium leading-5">
                    {item.title}
                  </p>
                </div>
              );
            })}

          </div>
        </div>
      </section>

      {/* NEW CUSTOMERS */}
      <section className="mb-6 rounded-2xl border border-[#e5eaf2] bg-white p-5 shadow-[0_3px_12px_rgba(20,55,100,0.06)]">

        <div className="mb-5 flex items-center justify-between gap-3">

          <h2 className="flex items-center gap-3 text-lg font-bold text-[#123b80] sm:text-xl">
            <Users size={25} />
            New Customers
          </h2>

          <Link
            href="/customers"
            className="flex shrink-0 items-center gap-2 text-sm font-semibold text-[#174b9b] transition hover:gap-3"
          >
            View All
            <ArrowRight size={18} />
          </Link>

        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">

          {newCustomers.length === 0 ? (
            <p className="text-sm text-gray-500">
              No customers found.
            </p>
          ) : (
            newCustomers.map((customer) => (
              <div
                key={customer.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e1e8f2] p-3 transition hover:shadow-sm sm:flex-nowrap"
              >

                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#e2edff] text-[#1760bb]">
                  <UserRound size={40} />
                </div>

                <div className="min-w-0 flex-1">

                  <h3 className="mb-2 truncate text-base font-bold text-[#102e65]">
                    {customer.name}
                  </h3>

                  <span className="mt-1 flex items-center gap-2 text-xs text-[#65758d]">
                    <MapPin size={15} />
                    {customer.area || "Not specified"}
                  </span>

                  <span className="mt-2 flex items-center gap-2 text-xs text-[#65758d]">
                    <CalendarDays size={15} />
                    Added:{" "}
                    {new Date(customer.date).toLocaleDateString("en-US")}
                  </span>

                </div>

                <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:flex-col">

                  <span className="rounded-full bg-[#e5efff] px-4 py-2 text-xs font-bold text-[#174b9b]">
                    New
                  </span>

                  <Link
                    href="/customers"
                    className="flex items-center gap-2 whitespace-nowrap rounded-full bg-[#174b9b] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-800"
                  >
                    View Details
                    <ArrowRight size={15} />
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