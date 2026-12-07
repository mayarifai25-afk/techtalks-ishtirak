"use server";

// app/customer/profile/actions.ts
import { headers } from "next/headers";
import { updateTag } from "next/cache";
import { getSql } from "@/lib/neon";
import { auth } from "@/lib/auth";
import { getCurrentCustomer } from "@/lib/customer";
import { normalizeLebanesePhoneNumber } from "@/lib/customer-identifier";

export type FormState = { ok: boolean; message: string };

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { customer } = await getCurrentCustomer();
  if (!customer) return { ok: false, message: "Customer not found." };

  const fullName = String(formData.get("fullName") ?? "").trim();
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();

  if (fullName.length < 2 || fullName.length > 80) return { ok: false, message: "Enter a valid full name." };
  if (address.length > 200 || area.length > 100) return { ok: false, message: "Address or area is too long." };

  // الهاتف اختياري: إذا فاضي منحافظ على القيمة الحالية بالداتابيس
  let phone: string | null = null;
  if (rawPhone) {
    phone = normalizeLebanesePhoneNumber(rawPhone);
    if (!phone) return { ok: false, message: "Enter a valid phone number." };
  }

  try {
    const sql = getSql();
    // One statement: updates customers, then copies name + phone to the linked users row.
    // The email is NOT changed here (it is the login identity).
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
          phone = COALESCE(${phone}, phone)
      WHERE customer_id IN (SELECT id FROM c)
    `;
  } catch (e) {
    console.error(e);
    // 23505 = unique violation (phone belongs to another user)
    if ((e as { code?: string }).code === "23505") {
      return { ok: false, message: "This phone number is already used by another account." };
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
    // Better Auth يخزّن الهاش بجدول account بالتنسيق الصحيح
    await auth.api.setPassword({
      body: { newPassword: password },
      headers: await headers(),
    });
  } catch (e) {
    console.error(e);
    return { ok: false, message: "Could not update the password. Please try again." };
  }

  return { ok: true, message: "Password updated." };
}