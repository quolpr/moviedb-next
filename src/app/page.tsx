import { redirect } from "next/navigation";
import { getOptionalSession } from "@/lib/dal";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function Home() {
  const session = await getOptionalSession();

  if (session) {
    redirect("/lists");
  }

  return (
    <div className="flex flex-1 flex-col items-center px-6 pt-32 pb-24 relative overflow-hidden min-h-[calc(100vh-4rem)]">
      {/* Atmospheric background gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_15%,oklch(0.2_0.04_75)_0%,transparent_70%)]" />
      <div className="absolute top-16 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl" />

      <div className="relative z-10 flex flex-col items-center gap-8 max-w-2xl text-center">
        <h1 className="font-heading text-6xl md:text-7xl font-bold tracking-tight text-foreground">
          Movie<span className="text-primary">DB</span>
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-lg">
          Curate cinema by the directors you love. Build lists, filter by era,
          and share your taste with the world.
        </p>
        <div className="flex gap-4 mt-4">
          <Link href="/signup">
            <Button
              size="lg"
              className="text-lg px-8 py-6 transition-all"
            >
              Get Started
            </Button>
          </Link>
          <Link href="/login">
            <Button
              variant="outline"
              size="lg"
              className="text-lg px-8 py-6 transition-all"
            >
              Log In
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
