"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldDescription } from "@/components/ui/field";
import { type AuthState } from "@/lib/actions/auth";

type AuthFormProps = {
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  submitLabel: string;
  altLink: { href: string; label: string };
};

export function AuthForm({ action, submitLabel, altLink }: AuthFormProps) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-6">
      <div className="w-full max-w-md">
        <h2 className="font-heading text-3xl font-bold text-center mb-8 tracking-tight">
          {submitLabel === "Log In" ? "Welcome Back" : "Create Account"}
        </h2>
        <form action={formAction} className="flex flex-col gap-5">
          {state?.message && (
            <p className="text-base text-destructive bg-destructive/10 px-4 py-3 rounded-lg">{state.message}</p>
          )}

          <Field data-invalid={state?.errors?.username ? true : undefined}>
            <FieldLabel htmlFor="username" className="text-base mb-2">Username</FieldLabel>
            <Input
              id="username"
              name="username"
              placeholder="Enter your username"
              className="h-12 text-base px-4"
              aria-invalid={state?.errors?.username ? true : undefined}
            />
            {state?.errors?.username && (
              <FieldDescription>{state.errors.username[0]}</FieldDescription>
            )}
          </Field>

          <Field data-invalid={state?.errors?.password ? true : undefined}>
            <FieldLabel htmlFor="password" className="text-base mb-2">Password</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="Enter your password"
              className="h-12 text-base px-4"
              aria-invalid={state?.errors?.password ? true : undefined}
            />
            {state?.errors?.password && (
              <FieldDescription>{state.errors.password[0]}</FieldDescription>
            )}
          </Field>

          <Button
            type="submit"
            disabled={pending}
            className="h-12 text-base mt-2"
          >
            {pending ? "Loading..." : submitLabel}
          </Button>

          <p className="text-center text-base text-muted-foreground mt-2">
            <a href={altLink.href} className="text-primary hover:text-primary/80 transition-colors">
              {altLink.label}
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
