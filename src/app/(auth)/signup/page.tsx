import { AuthForm } from "@/components/auth-form";
import { signup } from "@/lib/actions/auth";

export default function SignupPage() {
  return (
    <AuthForm
      action={signup}
      submitLabel="Sign Up"
      altLink={{ href: "/login", label: "Already have an account? Log in" }}
    />
  );
}
