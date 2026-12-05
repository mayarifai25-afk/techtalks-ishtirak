"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./Customers.css";

import {
  Users,
  Search,
  Phone,
  MapPin,
  CalendarDays,
  ArrowUpRight,
  Sparkles,
  X,
  UserRound,
  Hash,
} from "lucide-react";

type Customer = {
  id: string;
  fullName: string;
  phone: string | null;
  address: string | null;
  area: string | null;
  customerStatus: string;
  registrationDate: Date | string;
};

type Props = {
  customers: Customer[];
};

const INITIAL_VISIBLE_COUNT = 6;

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatPhone(phone: string | null | undefined) {
  if (!phone || phone.startsWith("no-phone:")) {
    return "Not provided";
  }

  return phone;
}

export default function CustomersClient({ customers }: Props) {
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // SEARCH
  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return customers;

    return customers.filter((customer) =>
      [
        customer.fullName,
        customer.phone,
        customer.address,
        customer.area,
        customer.customerStatus,
      ].some((value) => String(value ?? "").toLowerCase().includes(query))
    );
  }, [customers, search]);

  // VISIBLE LIST (LIMIT UNTIL SHOW ALL IS CLICKED)
  const visibleCustomers = useMemo(() => {
    if (showAll || search.trim()) {
      return filteredCustomers;
    }
    return filteredCustomers.slice(0, INITIAL_VISIBLE_COUNT);
  }, [filteredCustomers, showAll, search]);

  const hasMoreCustomers =
    !search.trim() && filteredCustomers.length > INITIAL_VISIBLE_COUNT;

  // MODAL ESCAPE + BODY SCROLL LOCK
  useEffect(() => {
    if (!selectedCustomer) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedCustomer(null);
      }
    };

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [selectedCustomer]);

  const selectedIsActive =
    String(selectedCustomer?.customerStatus ?? "").toLowerCase() === "active";

  const openCustomerDetails = (customer: Customer) => {
    setSelectedCustomer(customer);
  };

  const closeCustomerDetails = () => {
    setSelectedCustomer(null);
  };

  return (
    <main className="min-h-screen w-full bg-[#f4f7fc] p-4 text-[#102e65] sm:p-6 lg:p-8">
      {/* PAGE HEADER */}
      <section
        style={{ animationDelay: "0ms" }}
        className="cust-reveal mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-center"
      >
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#5275ae]">
            <Users size={17} />
            Customer Management
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#102e65] sm:text-4xl">
            Customers
          </h1>

          <p className="mt-2 text-sm text-slate-500 sm:text-base">
            Manage and keep track of your customers.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-4 py-3 shadow-sm">
          <CalendarDays size={18} className="text-[#174b9b]" />

          <span className="text-sm font-medium text-slate-600">
            {new Date().toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>
      </section>

      {/* SUMMARY CARDS */}
      <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* TOTAL CUSTOMERS */}
        <div
          style={{ animationDelay: "140ms" }}
          className="cust-reveal group relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#102b78] via-[#1749b8] to-[#3185f5] p-6 text-white shadow-[0_10px_30px_rgba(23,73,184,0.20)] transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_20px_45px_rgba(23,73,184,0.35)]"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 -z-10 h-40 w-40 rounded-full bg-white/10 blur-sm transition-transform duration-700 group-hover:scale-150" />
          <div className="pointer-events-none absolute -bottom-16 left-1/3 -z-10 h-40 w-40 rounded-full bg-cyan-300/10 blur-2xl" />

          <div className="relative flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-blue-100">
                Total Customers
              </p>

              <h2 className="mt-3 text-4xl font-extrabold">
                {customers.length}
              </h2>

              <p className="mt-2 text-xs text-blue-100">
                All registered customers
              </p>
            </div>

            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-inner backdrop-blur-md transition-all duration-500 group-hover:rotate-6 group-hover:scale-110">
              <Users size={30} />
            </div>
          </div>
        </div>

        {/* SEARCH RESULTS */}
        <div
          style={{ animationDelay: "260ms" }}
          className="cust-reveal group relative isolate overflow-hidden rounded-2xl border border-blue-100 bg-white p-6 shadow-sm transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_15px_35px_rgba(37,99,235,0.12)]"
        >
          <div className="pointer-events-none absolute -right-8 -top-8 -z-10 h-36 w-36 rounded-full bg-blue-50 transition-transform duration-700 group-hover:scale-150" />

          <div className="relative flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Search Results
              </p>

              <h2 className="mt-3 text-4xl font-extrabold text-[#102e65]">
                {filteredCustomers.length}
              </h2>

              <p className="mt-2 text-xs text-slate-400">
                Customers matching your search
              </p>
            </div>

            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#174b9b] transition-all duration-500 group-hover:rotate-6 group-hover:scale-110">
              <Search size={28} />
            </div>
          </div>
        </div>
      </section>

      {/* CUSTOMERS SECTION */}
      <section
        style={{ animationDelay: "380ms" }}
        className="cust-reveal overflow-hidden rounded-2xl border border-[#e2eaf6] bg-white shadow-[0_4px_20px_rgba(20,60,120,0.05)]"
      >
        {/* SECTION HEADER */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles size={20} className="text-[#2864c7]" />

              <h2 className="text-xl font-bold text-[#102e65]">
                All Customers
              </h2>
            </div>

            <p className="mt-1 text-sm text-slate-400">
              Browse and search your customers
            </p>
          </div>

          {/* SEARCH */}
          <div className="relative w-full sm:max-w-[320px]">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setShowAll(false);
              }}
              placeholder="Search name, phone, area..."
              className="w-full rounded-xl border border-slate-200 bg-[#f8faff] py-3 pl-11 pr-10 text-sm outline-none transition-all placeholder:text-slate-400 focus:border-[#2864c7] focus:ring-4 focus:ring-blue-100"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-red-500"
              >
                <X size={17} />
              </button>
            )}
          </div>
        </div>

        {/* CUSTOMER LIST */}
        <div className="p-4 sm:p-6">
          {visibleCustomers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-blue-50 text-[#2864c7]">
                <Users size={38} />
              </div>

              <h3 className="text-lg font-bold text-[#102e65]">
                No customers found
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                Try searching with another name or phone number.
              </p>

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="mt-4 rounded-lg bg-[#174b9b] px-5 py-2 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:scale-95"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {visibleCustomers.map((customer, index) => {
                  const isActive =
                    String(customer.customerStatus).toLowerCase() === "active";

                  return (
                    <article
                      key={`${search}-${customer.id}`}
                      style={{
                        animationDelay: `${460 + Math.min(index, 12) * 90}ms`,
                      }}
                      className="cust-card-reveal group relative isolate overflow-hidden rounded-2xl border border-blue-300/30 bg-gradient-to-br from-[#102b78] via-[#1749b8] to-[#2879ed] p-5 text-white shadow-[0_10px_28px_rgba(18,63,160,0.22)] transition-all duration-500 ease-out hover:-translate-y-2 hover:scale-[1.015] hover:shadow-[0_22px_50px_rgba(18,63,160,0.38)] sm:p-6"
                    >
                      {/* BACKGROUND GLOW */}
                      <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full bg-cyan-300/15 blur-2xl transition-all duration-700 group-hover:scale-150 group-hover:bg-cyan-200/25" />
                      <div className="pointer-events-none absolute -bottom-24 left-1/4 -z-10 h-52 w-52 rounded-full bg-blue-300/20 blur-2xl transition-all duration-700 group-hover:scale-150" />
                      <div className="pointer-events-none absolute -left-10 top-1/2 -z-10 h-40 w-40 -translate-y-1/2 rounded-full bg-indigo-400/10 blur-3xl" />

                      {/* LIGHT SWEEP */}
                      <div className="pointer-events-none absolute inset-y-0 -left-1/2 z-20 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-1000 ease-in-out group-hover:translate-x-[450%]" />

                      {/* TOP BLUE LINE */}
                      <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-cyan-200/80 to-transparent opacity-70 transition-all duration-500 group-hover:inset-x-2 group-hover:opacity-100" />

                      {/* CUSTOMER HEADER */}
                      <div className="relative flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-gradient-to-br from-white/30 to-white/10 text-lg font-extrabold text-white shadow-lg backdrop-blur-md transition-all duration-500 group-hover:rotate-3 group-hover:scale-110 group-hover:border-cyan-200/70">
                            {getInitials(customer.fullName)}

                            <div className="absolute -inset-1 -z-10 rounded-2xl bg-cyan-300/20 opacity-0 blur-md transition-opacity duration-500 group-hover:opacity-100" />
                          </div>

                          <div className="min-w-0">
                            <h3 className="truncate text-lg font-bold text-white drop-shadow-sm">
                              {customer.fullName}
                            </h3>

                            <p className="mt-1 text-xs font-medium text-blue-100/80">
                              Customer
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold shadow-sm backdrop-blur-md ${
                            isActive
                              ? "border-emerald-200/30 bg-emerald-300/20 text-emerald-100"
                              : "border-white/20 bg-white/10 text-blue-100"
                          }`}
                        >
                          <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                          {customer.customerStatus}
                        </span>
                      </div>

                      {/* DIVIDER */}
                      <div className="my-5 border-t border-dashed border-white/20 transition-colors duration-500 group-hover:border-cyan-200/40" />

                      {/* CUSTOMER DETAILS */}
                      <div className="relative grid grid-cols-1 gap-5 sm:grid-cols-2">
                        {/* PHONE */}
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-cyan-100 shadow-inner backdrop-blur-md transition-all duration-300 group-hover:border-cyan-200/40 group-hover:bg-white/20">
                            <Phone size={18} />
                          </div>

                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-blue-200">
                              Phone
                            </p>

                            <p className="mt-1 truncate text-sm font-semibold text-white">
                              {formatPhone(customer.phone)}
                            </p>
                          </div>
                        </div>

                        {/* AREA */}
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-cyan-100 shadow-inner backdrop-blur-md transition-all duration-300 group-hover:border-cyan-200/40 group-hover:bg-white/20">
                            <MapPin size={18} />
                          </div>

                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-blue-200">
                              Area
                            </p>

                            <p className="mt-1 truncate text-sm font-semibold text-white">
                              {customer.area || "Not specified"}
                            </p>
                          </div>
                        </div>

                        {/* REGISTRATION DATE */}
                        <div className="flex min-w-0 items-center gap-3 sm:col-span-2">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-cyan-100 shadow-inner backdrop-blur-md transition-all duration-300 group-hover:border-cyan-200/40 group-hover:bg-white/20">
                            <CalendarDays size={18} />
                          </div>

                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-blue-200">
                              Registration Date
                            </p>

                            <p className="mt-1 text-sm font-semibold text-white">
                              {formatDate(customer.registrationDate)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* CARD FOOTER */}
                      <div className="relative mt-5 flex items-center justify-between gap-3 border-t border-white/20 pt-4">
                        <span className="min-w-0 truncate text-xs font-medium text-blue-200">
                          ID: {customer.id.slice(0, 8)}
                        </span>

                        <button
                          type="button"
                          onClick={() => openCustomerDetails(customer)}
                          className="group/btn flex shrink-0 items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-4 py-2.5 text-xs font-bold text-white shadow-lg backdrop-blur-md transition-all duration-300 hover:border-white/40 hover:bg-white hover:text-[#174b9b] hover:shadow-[0_8px_20px_rgba(0,0,0,0.15)] active:scale-95"
                        >
                          View Details

                          <ArrowUpRight
                            size={16}
                            className="transition-transform duration-300 group-hover/btn:translate-x-1 group-hover/btn:-translate-y-1"
                          />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* SHOW ALL / SHOW LESS BUTTON */}
              {hasMoreCustomers && (
                <div className="mt-7 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="rounded-xl border border-blue-200 bg-[#f0f6ff] px-6 py-2.5 text-xs font-bold text-[#174b9b] shadow-sm transition-all duration-200 hover:border-[#2864c7] hover:bg-[#174b9b] hover:text-white active:scale-95"
                  >
                    {showAll
                      ? "Show Less"
                      : `Show All (${filteredCustomers.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="border-t border-slate-100 bg-[#f9fbff] px-5 py-4 text-center text-xs text-slate-400">
          Showing {visibleCustomers.length} of {filteredCustomers.length}{" "}
          customers
        </div>
      </section>

      {/* CUSTOMER DETAILS MODAL */}
      {mounted &&
        selectedCustomer &&
        createPortal(
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeCustomerDetails();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-modal-title"
              className="modal-panel"
            >
              {/* MODAL HEADER */}
              <div className="cm-header">
                <button
                  type="button"
                  onClick={closeCustomerDetails}
                  aria-label="Close details"
                  className="cm-close-x"
                >
                  <X size={26} />
                </button>

                <div className="cm-header-inner">
                  <div className="cm-avatar">
                    {getInitials(selectedCustomer.fullName)}
                  </div>

                  <div className="cm-header-text">
                    <p className="cm-subtitle">Customer Details</p>

                    <h2 id="customer-modal-title" className="cm-name">
                      {selectedCustomer.fullName}
                    </h2>

                    <span
                      className={`cm-status ${
                        selectedIsActive ? "is-active" : ""
                      }`}
                    >
                      <span className="cm-status-dot" />
                      {selectedCustomer.customerStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* MODAL BODY */}
              <div className="customer-model-body">
                <h3 className="cm-section-title">
                  <UserRound size={24} />
                  Personal Information
                </h3>

                {/* FULL NAME */}
                <div className="detail-row">
                  <div className="detail-icon">
                    <UserRound size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Full Name</p>

                    <p className="detail-value">{selectedCustomer.fullName}</p>
                  </div>
                </div>

                {/* PHONE */}
                <div className="detail-row">
                  <div className="detail-icon">
                    <Phone size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Phone Number</p>

                    <p className="detail-value">
                      {formatPhone(selectedCustomer.phone)}
                    </p>
                  </div>
                </div>

                {/* ADDRESS */}
                <div className="detail-row">
                  <div className="detail-icon">
                    <MapPin size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Address</p>

                    <p className="detail-value">
                      {selectedCustomer.address || "Not provided"}
                    </p>
                  </div>
                </div>

                {/* AREA */}
                <div className="detail-row">
                  <div className="detail-icon">
                    <MapPin size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Area</p>

                    <p className="detail-value">
                      {selectedCustomer.area || "Not specified"}
                    </p>
                  </div>
                </div>

                {/* REGISTRATION DATE */}
                <div className="detail-row is-wide">
                  <div className="detail-icon">
                    <CalendarDays size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Registration Date</p>

                    <p className="detail-value">
                      {formatDate(selectedCustomer.registrationDate)}
                    </p>
                  </div>
                </div>

                {/* CUSTOMER ID */}
                <div className="detail-row is-wide">
                  <div className="detail-icon">
                    <Hash size={26} />
                  </div>

                  <div className="detail-text">
                    <p className="detail-label">Customer ID</p>

                    <p className="detail-value is-small">{selectedCustomer.id}</p>
                  </div>
                </div>
              </div>

              {/* MODAL FOOTER */}
              <div className="cm-footer">
                <button
                  type="button"
                  onClick={closeCustomerDetails}
                  className="cm-close-btn"
                >
                  <X size={22} />
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
}