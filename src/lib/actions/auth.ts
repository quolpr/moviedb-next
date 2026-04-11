"use server";

import bcrypt from "bcrypt";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod/v4";
import { redirect } from "next/navigation";
import { appDb } from "@/db/app";
import { users } from "@/db/app-schema";
import { eq, sql } from "drizzle-orm";
import { createSession, deleteSession } from "@/lib/session";
import { ensureAdminBootstrap } from "@/lib/dal";

const SignupSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(50)
    .trim(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .trim(),
});

const LoginSchema = z.object({
  username: z.string().min(1, "Username is required").trim(),
  password: z.string().min(1, "Password is required").trim(),
});

export type AuthState = {
  errors?: {
    username?: string[];
    password?: string[];
  };
  message?: string;
} | undefined;

export async function signup(
  _state: AuthState,
  formData: FormData
): Promise<AuthState> {
  const validatedFields = SignupSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!validatedFields.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of validatedFields.error.issues) {
      const key = String(issue.path[0]);
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return { errors: fieldErrors };
  }

  const { username, password } = validatedFields.data;
  await ensureAdminBootstrap();

  const existing = await appDb.query.users.findFirst({
    where: eq(users.username, username),
  });

  if (existing) {
    return {
      message: "Username already taken.",
    };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = uuidv4();
  const [{ count }] = await appDb
    .select({ count: sql<number>`count(*)` })
    .from(users);

  await appDb.insert(users).values({
    id,
    username,
    passwordHash,
    isAdmin: count === 0,
  });

  await createSession(id);
  redirect("/lists");
}

export async function login(
  _state: AuthState,
  formData: FormData
): Promise<AuthState> {
  const validatedFields = LoginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!validatedFields.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of validatedFields.error.issues) {
      const key = String(issue.path[0]);
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return { errors: fieldErrors };
  }

  const { username, password } = validatedFields.data;
  await ensureAdminBootstrap();

  const user = await appDb.query.users.findFirst({
    where: eq(users.username, username),
  });

  if (!user) {
    return { message: "Invalid username or password." };
  }

  const passwordMatch = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatch) {
    return { message: "Invalid username or password." };
  }

  await createSession(user.id);
  redirect("/lists");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
