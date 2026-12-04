"use client";

// components/customer/ProfileForm.tsx
import { useActionState, useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { updateProfile, type FormState } from "@/app/customer/profile/actions";

type Props = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
};

const initial: FormState = { ok: false, message: "" };

function View({ label, value }: { label: string; value: string | null }) {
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
      <input className="cx-input" name={name} type={type} defaultValue={defaultValue} required={required} />
    </label>
  );
}

export default function ProfileForm({ id, fullName, phone, email, address, area }: Props) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateProfile, initial);

  // close the form after a successful save
  useEffect(() => {
    if (state.ok) setEditing(false);
  }, [state]);

  return (
    <div className="cx-card">
      <div className="cx-card-top">
        <h2>Personal information</h2>
        <button type="button" className="cx-btn ghost" onClick={() => setEditing((v) => !v)}>
          {editing ? <X size={14} /> : <Pencil size={14} />}
          {editing ? "Cancel" : "Edit profile"}
        </button>
      </div>

      {state.message && <p className={`cx-msg ${state.ok ? "ok" : "bad"}`}>{state.message}</p>}

      {editing ? (
        <form action={action}>
          <div className="cx-fields">
            <Input label="FULL NAME" name="fullName" defaultValue={fullName} required />
            <Input label="PHONE" name="phone" defaultValue={phone} required />
            <Input label="EMAIL" name="email" type="email" defaultValue={email ?? ""} required />
            <View label="CUSTOMER ID" value={id.slice(0, 8).toUpperCase()} />
          </div>

          <h2>Address</h2>
          <div className="cx-fields">
            <Input label="ADDRESS" name="address" defaultValue={address ?? ""} />
            <Input label="AREA" name="area" defaultValue={area ?? ""} />
          </div>

          <div className="cx-actions">
            <button type="submit" className="cx-btn" disabled={pending}>
              {pending ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl className="cx-fields">
            <View label="FULL NAME" value={fullName} />
            <View label="PHONE" value={phone} />
            <View label="EMAIL" value={email} />
            <View label="CUSTOMER ID" value={id.slice(0, 8).toUpperCase()} />
          </dl>

          <h2>Address</h2>
          <dl className="cx-fields">
            <View label="ADDRESS" value={address} />
            <View label="AREA" value={area} />
          </dl>
        </>
      )}
    </div>
  );
}