
"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronDown, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/app/providers";

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};

type NotificationsResponse = {
  notifications: Notification[];
  unreadCount: number;
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function TopBar({ name }: { name: string }) {
  const pathname = usePathname();
  const { locale, setLocale, t } = useLanguage();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const isArabic = locale === "ar";

  const pageTitle =
    pathname === "/customer"
      ? t("overview")
      : pathname === "/customer/consumption"
        ? t("consumption")
        : pathname === "/customer/bills"
          ? t("bills")
          : t("profile");

  async function loadNotifications() {
    try {
      setLoading(true);
      setError(false);

      const response = await fetch("/api/customer/notifications", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Could not load notifications");
      }

      const data: NotificationsResponse = await response.json();

      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      console.error(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [locale]);

  async function toggleNotifications() {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);

    if (nextOpen) {
      await loadNotifications();
    }
  }

  async function markAsRead(id: string) {
    try {
      const response = await fetch("/api/customer/notifications", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      if (!response.ok) {
        throw new Error("Could not update notification");
      }

      setNotifications((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, readAt: new Date().toISOString() }
            : item
        )
      );

      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (err) {
      console.error(err);
    }
  }

  function toggleLanguage() {
    setLocale(locale === "en" ? "ar" : "en");
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString(
      isArabic ? "ar-LB" : "en-GB",
      {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  }

  return (
    <div className="cx-topbar">
      <div className="cx-page-heading">
        <p>{t("customer.dashboard")}</p>
        <h1>{pageTitle}</h1>
        <span />
      </div>

      <div className="cx-topbar-actions">
        <button
          type="button"
          className="cx-language"
          onClick={toggleLanguage}
        >
          <span>文</span>
          {locale === "en" ? "العربية" : "English"}
        </button>

        <div style={{ position: "relative" }}>
          <button
            type="button"
            className="cx-bell"
            aria-label={t("notifications")}
            aria-expanded={isOpen}
            onClick={toggleNotifications}
          >
            <Bell size={19} />

            {unreadCount > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: "-7px",
                  right: "-7px",
                  minWidth: "19px",
                  height: "19px",
                  padding: "0 4px",
                  borderRadius: "20px",
                  background: "#dc2626",
                  color: "#fff",
                  fontSize: "11px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {isOpen && (
            <div
              dir={isArabic ? "rtl" : "ltr"}
              style={{
                position: "absolute",
                top: "45px",
                [isArabic ? "left" : "right"]: 0,
                width: "min(350px, calc(100vw - 30px))",
                maxHeight: "420px",
                overflowY: "auto",
                background: "#fff",
                border: "1px solid #e5e7eb",
                borderRadius: "12px",
                boxShadow: "0 8px 30px rgba(0,0,0,0.12)",
                zIndex: 100,
                color: "#111827",
              }}
            >
              <div
                style={{
                  padding: "15px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                <strong>
                  {isArabic ? "الإشعارات" : "Notifications"}
                </strong>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label={isArabic ? "إغلاق" : "Close"}
                  style={{
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {loading ? (
                <p style={{ padding: "20px", textAlign: "center" }}>
                  {isArabic ? "جارٍ التحميل..." : "Loading..."}
                </p>
              ) : error ? (
                <p style={{ padding: "20px", textAlign: "center" }}>
                  {isArabic
                    ? "تعذّر تحميل الإشعارات."
                    : "Could not load notifications."}
                </p>
              ) : notifications.length === 0 ? (
                <p
                  style={{
                    padding: "25px 15px",
                    textAlign: "center",
                    color: "#6b7280",
                  }}
                >
                  {isArabic
                    ? "لا توجد إشعارات حالياً"
                    : "No notifications yet"}
                </p>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      !item.readAt && markAsRead(item.id)
                    }
                    style={{
                      width: "100%",
                      padding: "14px",
                      display: "block",
                      textAlign: isArabic ? "right" : "left",
                      border: "none",
                      borderBottom: "1px solid #f1f1f1",
                      background: item.readAt ? "#fff" : "#f0f7ff",
                      cursor: item.readAt ? "default" : "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <strong style={{ fontSize: "14px" }}>
                        {item.title}
                      </strong>

                      {!item.readAt && (
                        <span
                          style={{
                            width: "8px",
                            height: "8px",
                            flexShrink: 0,
                            borderRadius: "50%",
                            background: "#2563eb",
                          }}
                        />
                      )}
                    </div>

                    <p
                      style={{
                        margin: "7px 0",
                        fontSize: "13px",
                        color: "#4b5563",
                      }}
                    >
                      {item.message}
                    </p>

                    <small style={{ color: "#9ca3af" }}>
                      {formatDate(item.createdAt)}
                    </small>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="cx-user">
          <span className="cx-avatar">{initials(name)}</span>
          <span className="cx-user-name">{name}</span>
          <ChevronDown size={16} />
        </div>
      </div>
    </div>
  );
}
