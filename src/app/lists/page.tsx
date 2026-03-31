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
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">My Lists</h1>
      </div>
      <ListsClient lists={userLists} />
    </div>
  );
}
