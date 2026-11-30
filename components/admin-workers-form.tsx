"use client";

import { useState, type FormEvent } from "react";
import { workerCreationSchema } from "@/lib/validation";

export default function AdminWorkersForm() {
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const validation = workerCreationSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
    });

    if (!validation.success) {
      setErrorMessage(validation.error.issues[0]?.message ?? "Invalid details.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const result = (await response.json()) as {
        message?: string;
        user?: { email: string };
      };

      if (!response.ok) {
        setErrorMessage(result.message ?? "The worker account could not be created.");
        return;
      }

      setSuccessMessage(
        `The invitation was accepted for delivery to ${result.user?.email ?? validation.data.email}.`,
      );
      form.reset();
    } catch {
      setErrorMessage("The worker account could not be created. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Full name</span>
        <input
          autoComplete="name"
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
          maxLength={40}
          minLength={2}
          name="name"
          required
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Company email</span>
        <input
          autoComplete="email"
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
          name="email"
          placeholder="name@ishtirak.com"
          required
          type="email"
        />
      </label>

      {errorMessage && (
        <p aria-live="polite" className="text-sm text-red-700" role="alert">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p aria-live="polite" className="text-sm text-emerald-800" role="status">
          {successMessage}
        </p>
      )}

      <button
        className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051d5] disabled:cursor-wait disabled:opacity-70"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Sending invitation..." : "Create worker"}
      </button>
    </form>
  );
}
