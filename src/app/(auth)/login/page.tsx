import { AuthForm } from "@/components/auth-form";
import { login } from "@/lib/actions/auth";

export default function LoginPage() {
  return (
    <AuthForm
      action={login}
      submitLabel="Log In"
      altLink={{ href: "/signup", label: "Don't have an account? Sign up" }}
    />
  );
}
