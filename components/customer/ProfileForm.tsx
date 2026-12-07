"use client";

import { useActionState, useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { updateProfile, type FormState } from "@/app/customer/profile/actions";
import { useLanguage } from "@/app/providers";

type Props = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
};

const initial: FormState = { ok: false, message: "" };

function View({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <div className="cx-field">
      <dt>{label}</dt>
      <dd>{value || "-"}</dd>
    </div>
  );
}

function Input({
  label,
  name,
  defaultValue,
  required,
  type = "text",
}: {
  label: string;
  name: string;
  defaultValue: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="cx-field">
      <dt>{label}</dt>
      <input
        className="cx-input"
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
      />
    </label>
  );
}

export default function ProfileForm({
  id,
  fullName,
  phone,
  email,
  address,
  area,
}: Props) {
  const { locale } = useLanguage();
  const isArabic = locale === "ar";

  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateProfile, initial);

  useEffect(() => {
    if (state.ok) setEditing(false);
  }, [state]);

  const labels = {
    personalInfo: isArabic ? "المعلومات الشخصية" : "Personal information",
    cancel: isArabic ? "إلغاء" : "Cancel",
    edit: isArabic ? "تعديل الملف الشخصي" : "Edit profile",
    fullName: isArabic ? "الاسم الكامل" : "FULL NAME",
    phone: isArabic ? "رقم الهاتف" : "PHONE",
    email: isArabic ? "البريد الإلكتروني" : "EMAIL",
    customerId: isArabic ? "رقم المشترك" : "CUSTOMER ID",
    address: isArabic ? "العنوان" : "ADDRESS",
    area: isArabic ? "المنطقة" : "AREA",
    saving: isArabic ? "جارٍ الحفظ..." : "Saving...",
    save: isArabic ? "حفظ التغييرات" : "Save changes",
  };

  return (
    <div className="cx-card">
      <div className="cx-card-top">
        <h2>{labels.personalInfo}</h2>

        <button
          type="button"
          className="cx-btn ghost"
          onClick={() => setEditing((value) => !value)}
        >
          {editing ? <X size={14} /> : <Pencil size={14} />}
          {editing ? labels.cancel : labels.edit}
        </button>
      </div>

      {state.message && (
        <p className={`cx-msg ${state.ok ? "ok" : "bad"}`}>
          {state.message}
        </p>
      )}

      {editing ? (
        <form action={action}>
          <div className="cx-fields">
            <Input
              label={labels.fullName}
              name="fullName"
              defaultValue={fullName}
              required
            />
            <Input
              label={labels.phone}
              name="phone"
              defaultValue={phone}
              required
            />
            <Input
              label={labels.email}
              name="email"
              type="email"
              defaultValue={email ?? ""}
              required
            />
            <View
              label={labels.customerId}
              value={id.slice(0, 8).toUpperCase()}
            />
          </div>

          <h2>{labels.address}</h2>

          <div className="cx-fields">
            <Input
              label={labels.address}
              name="address"
              defaultValue={address ?? ""}
            />
            <Input
              label={labels.area}
              name="area"
              defaultValue={area ?? ""}
            />
          </div>

          <div className="cx-actions">
            <button type="submit" className="cx-btn" disabled={pending}>
              {pending ? labels.saving : labels.save}
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl className="cx-fields">
            <View label={labels.fullName} value={fullName} />
            <View label={labels.phone} value={phone} />
            <View label={labels.email} value={email} />
            <View
              label={labels.customerId}
              value={id.slice(0, 8).toUpperCase()}
            />
          </dl>

          <h2>{labels.address}</h2>

          <dl className="cx-fields">
            <View label={labels.address} value={address} />
            <View label={labels.area} value={area} />
          </dl>
        </>
      )}
    </div>
  );
}