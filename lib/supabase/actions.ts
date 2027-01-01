"use server";

import { createSupabaseServerClient } from "./server";

import type { LoginActionState } from "./types";

export async function signInAdmin(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const email = formData.get("email");
  const password = formData.get("password");

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return { kind: "error", message: "Masukkan email dan password akun Admin." };
  }

  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return { kind: "error", message: "Konfigurasi Supabase belum tersedia." };
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (signInError) {
    return { kind: "error", message: "Email atau password tidak valid." };
  }

  const { data: isAdmin, error: roleError } = await supabase.rpc("is_admin");
  if (roleError || isAdmin !== true) {
    await supabase.auth.signOut();
    return { kind: "error", message: "Akun ini tidak memiliki akses Admin yang terdaftar." };
  }

  return {
    kind: "success",
    message: "Sesi Admin aktif. Dashboard Admin belum dibuat pada tahap ini.",
  };
}

export async function signOutAdmin() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
}
