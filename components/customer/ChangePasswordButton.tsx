"use client";

// components/customer/ChangePasswordButton.tsx
// Button for the profile header card + the popup (dialog). Replaces PasswordCard.tsx.
import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, X } from "lucide-react";
import { changePassword, type FormState } from "@/app/customer/profile/actions";

const initial: FormState = { ok: false, message: "" };

function PasswordInput({ label, name }: { label: string; name: string }) {
  const id = useId();
  const [show, setShow] = useState(false);

  return (
    <div className="cx-pw-field">
      <label htmlFor={id}>{label}</label>
      <div className="cx-pw">
        <input id={id} name={name} type={show ? "text" : "password"} autoComplete="new-password" required minLength={8} />
        <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((v) => !v)}>
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

function PasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [state, action, pending] = useActionState(changePassword, initial);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={action}>
      <PasswordInput label="New password" name="password" />
      <PasswordInput label="Confirm new password" name="confirm" />

      {state.message && !state.ok && <p className="cx-msg bad">{state.message}</p>}

      <div className="cx-dialog-actions">
        <button type="button" className="cx-pill-btn light" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="cx-pill-btn dark" disabled={pending}>
          {pending ? "Updating..." : "Update password"}
        </button>
      </div>
    </form>
  );
}

export default function ChangePasswordButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [formKey, setFormKey] = useState(0);
  const [saved, setSaved] = useState(false);

  const openDialog = () => {
    setSaved(false);
    setFormKey((k) => k + 1); // fresh, empty form every time
    dialog.current?.showModal();
  };
  const close = useCallback(() => dialog.current?.close(), []);
  const done = useCallback(() => {
    dialog.current?.close();
    setSaved(true);
  }, []);

  return (
    <div className="cx-head-action">
      {saved && (
        <span className="cx-saved" role="status">
          <Check size={14} />
          Password updated
        </span>
      )}
      <button type="button" className="cx-btn ghost" onClick={openDialog}>
        <KeyRound size={14} />
        Change password
      </button>

      <dialog
        ref={dialog}
        className="cx-dialog"
        aria-labelledby="cx-pw-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) close(); // click on the dark backdrop
        }}
      >
        <div className="cx-dialog-body">
          <div className="cx-dialog-head">
            <h2 id="cx-pw-title">Change password</h2>
            <button type="button" className="cx-dialog-x" aria-label="Close" onClick={close}>
              <X size={22} />
            </button>
          </div>
          <PasswordForm key={formKey} onDone={done} onCancel={close} />
        </div>
      </dialog>
    </div>
  );
}