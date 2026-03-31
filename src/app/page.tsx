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
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-4xl font-bold tracking-tight">MovieDB</h1>
      <p className="max-w-md text-center text-muted-foreground">
        Create curated movie lists by your favorite directors. Search, filter by
        year, and share your lists with the world.
      </p>
      <div className="flex gap-3">
        <Link href="/signup">
          <Button size="lg">Get Started</Button>
        </Link>
        <Link href="/login">
          <Button variant="outline" size="lg">
            Log In
          </Button>
        </Link>
      </div>
    </div>
  );
}
