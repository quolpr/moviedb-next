import { verifySession } from "@/lib/dal";
import { appDb } from "@/db/app";
import { lists } from "@/db/app-schema";
import { eq } from "drizzle-orm";
import { ListsClient } from "./lists-client";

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
      <ListsClient lists={userLists} />
    </div>
  );
}
