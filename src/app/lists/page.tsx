import { verifySession } from "@/lib/dal";
import { appDb } from "@/db/app";
import { lists } from "@/db/app-schema";
import { eq } from "drizzle-orm";
import Link from "next/link";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { deleteList } from "@/lib/actions/lists";
import { NewListDialog, RenameListDialog } from "./lists-client";

export default async function ListsPage() {
  const session = await verifySession();

  const userLists = await appDb.query.lists.findMany({
    where: eq(lists.userId, session.userId),
    orderBy: (lists, { desc }) => [desc(lists.createdAt)],
  });

  return (
    <div className="container mx-auto max-w-4xl px-6 py-12">
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-heading text-4xl font-bold tracking-tight">My Lists</h1>
      </div>
      <NewListDialog />

      {userLists.length === 0 ? (
        <div className="py-20 text-center">
          <p className="mb-2 text-xl text-muted-foreground">No lists yet</p>
          <p className="text-muted-foreground/70">
            Create your first curated collection.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {userLists.map((list) => (
            <Card
              key={list.id}
              className="group transition-all duration-300 hover:border-border hover:shadow-lg"
            >
              <CardHeader className="flex flex-row items-center justify-between p-6">
                <Link href={`/list/${list.id}`} className="flex-1">
                  <CardTitle className="text-xl font-semibold">
                    {list.name}
                  </CardTitle>
                  <CardDescription className="mt-1 text-base">
                    {list.isPublic ? "Public" : "Private"} &middot;{" "}
                    {new Date(list.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </CardDescription>
                </Link>
                <div className="flex items-center gap-3">
                  <RenameListDialog listId={list.id} name={list.name} />
                  <form action={deleteList}>
                    <input type="hidden" name="listId" value={list.id} />
                    <Button
                      variant="destructive"
                      className="text-base"
                      type="submit"
                    >
                      Delete
                    </Button>
                  </form>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
