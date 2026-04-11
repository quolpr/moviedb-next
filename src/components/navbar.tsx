import Link from "next/link";
import { getOptionalViewer } from "@/lib/dal";
import { logout } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

export async function Navbar() {
  const viewer = await getOptionalViewer();

  return (
    <header className="border-b border-border/50 bg-background/80 backdrop-blur-md sticky top-0 z-50">
      <div className="container mx-auto flex h-16 items-center justify-between px-6">
        <Link
          href={viewer ? "/lists" : "/"}
          className="font-heading text-xl font-semibold tracking-wide transition-colors"
        >
          MovieDB
        </Link>
        <nav className="flex items-center gap-3">
          {viewer ? (
            <>
              <Link href="/lists">
                <Button variant="ghost" className="text-base">
                  My Lists
                </Button>
              </Link>
              {viewer.isAdmin ? (
                <Link href="/admin">
                  <Button variant="ghost" className="text-base">
                    Admin
                  </Button>
                </Link>
              ) : null}
              <form action={logout}>
                <Button variant="outline" className="text-base" type="submit">
                  Log Out
                </Button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" className="text-base">
                  Log In
                </Button>
              </Link>
              <Link href="/signup">
                <Button className="text-base">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
