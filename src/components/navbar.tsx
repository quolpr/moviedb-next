import Link from "next/link";
import { getOptionalSession } from "@/lib/dal";
import { logout } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

export async function Navbar() {
  const session = await getOptionalSession();

  return (
    <header className="border-b bg-background">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link href={session ? "/lists" : "/"} className="text-lg font-semibold">
          MovieDB
        </Link>
        <nav className="flex items-center gap-2">
          {session ? (
            <>
              <Link href="/lists">
                <Button variant="ghost" size="sm">
                  My Lists
                </Button>
              </Link>
              <form action={logout}>
                <Button variant="outline" size="sm" type="submit">
                  Log Out
                </Button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Log In
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">Sign Up</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
