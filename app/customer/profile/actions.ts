"use server";

// app/customer/profile/actions.ts
import { updateTag } from "next/cache";
import { getSql } from "@/lib/db";
import { getCurrentCustomer } from "@/lib/customer";
import { hashPassword } from "@/lib/password";
import { normalizeLebanesePhoneNumber } from "@/lib/customer-identifier";

export type FormState = { ok: boolean; message: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { customer } = await getCurrentCustomer();
  if (!customer) return { ok: false, message: "Customer not found." };

  const fullName = String(formData.get("fullName") ?? "").trim();
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const address = String(formData.get("address") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();

  if (fullName.length < 2 || fullName.length > 80) return { ok: false, message: "Enter a valid full name." };
  if (!EMAIL_RE.test(email) || email.length > 120) return { ok: false, message: "Enter a valid email address." };
  if (address.length > 200 || area.length > 100) return { ok: false, message: "Address or area is too long." };

  // الهاتف اختياري: إذا فاضي منحافظ على القيمة الحالية بالداتابيس
  let phone: string | null = null;
  if (rawPhone) {
    phone = normalizeLebanesePhoneNumber(rawPhone);
    if (!phone) return { ok: false, message: "Enter a valid phone number." };
  }

  try {
    const sql = getSql();
    // One statement: updates customers, then copies name + phone + email to the linked users row.
    // If any part fails, nothing is saved.
    await sql`
      WITH c AS (
        UPDATE customers
        SET full_name = ${fullName},
            phone = COALESCE(${phone}, phone),
            address = ${address || null},
            area = ${area || null}
        WHERE id = ${customer.id}
        RETURNING id
      )
      UPDATE users
      SET full_name = ${fullName},
          phone = COALESCE(${phone}, phone),
          email = ${email}
      WHERE customer_id IN (SELECT id FROM c)
    `;
  } catch (e) {
    console.error(e);
    // 23505 = unique violation (email or phone belongs to another user)
    if ((e as { code?: string }).code === "23505") {
      const constraint = (e as { constraint?: string }).constraint ?? "";
      return {
        ok: false,
        message: constraint.includes("phone")
          ? "This phone number is already used by another account."
          : "This email is already used by another account.",
      };
    }
    return { ok: false, message: "Could not save. Please try again." };
  }

  updateTag("customer");
  return { ok: true, message: "Profile updated." };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const { customer } = await getCurrentCustomer();
  if (!customer) return { ok: false, message: "Customer not found." };

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) return { ok: false, message: "Password must be at least 8 characters." };
  if (password.length > 128) return { ok: false, message: "Password is too long." };
  if (password !== confirm) return { ok: false, message: "Passwords do not match." };

  try {
    const hash = await hashPassword(password);
    const sql = getSql();
    const rows = await sql`
      UPDATE users
      SET password_hash = ${hash}
      WHERE customer_id = ${customer.id}
      RETURNING customer_id
    `;
    if ((rows as unknown[]).length === 0) {
      return { ok: false, message: "No login account is linked to this customer." };
    }
  } catch (e) {
    console.error(e);
    return { ok: false, message: "Could not update the password. Please try again." };
  }

  return { ok: true, message: "Password updated." };
}