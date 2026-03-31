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
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm">
        <form action={formAction} className="flex flex-col gap-4">
          {state?.message && (
            <p className="text-sm text-destructive">{state.message}</p>
          )}

          <Field data-invalid={state?.errors?.username ? true : undefined}>
            <FieldLabel htmlFor="username">Username</FieldLabel>
            <Input
              id="username"
              name="username"
              placeholder="Username"
              aria-invalid={state?.errors?.username ? true : undefined}
            />
            {state?.errors?.username && (
              <FieldDescription>{state.errors.username[0]}</FieldDescription>
            )}
          </Field>

          <Field data-invalid={state?.errors?.password ? true : undefined}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="Password"
              aria-invalid={state?.errors?.password ? true : undefined}
            />
            {state?.errors?.password && (
              <FieldDescription>{state.errors.password[0]}</FieldDescription>
            )}
          </Field>

          <Button type="submit" disabled={pending}>
            {pending ? "Loading..." : submitLabel}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            <a href={altLink.href} className="underline hover:text-foreground">
              {altLink.label}
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
