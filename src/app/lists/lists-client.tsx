"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createList, deleteList, renameList } from "@/lib/actions/lists";

type ListItem = {
  id: string;
  name: string;
  isPublic: boolean;
  createdAt: Date;
};

export function ListsClient({ lists }: { lists: ListItem[] }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState<string | null>(null);

  return (
    <>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogTrigger render={<Button className="mb-6" />}>
          New List
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New List</DialogTitle>
          </DialogHeader>
          <form action={createList} className="flex flex-col gap-4">
            <Input name="name" placeholder="List name" required autoFocus />
            <Button type="submit">Create</Button>
          </form>
        </DialogContent>
      </Dialog>

      {lists.length === 0 ? (
        <p className="text-muted-foreground text-center py-12">
          No lists yet. Create your first one!
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {lists.map((list) => (
            <Card key={list.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <Link href={`/list/${list.id}`} className="flex-1">
                  <CardTitle className="text-lg hover:underline">
                    {list.name}
                  </CardTitle>
                  <CardDescription>
                    {list.isPublic ? "Public" : "Private"} &middot;{" "}
                    {new Date(list.createdAt).toLocaleDateString()}
                  </CardDescription>
                </Link>
                <div className="flex items-center gap-2">
                  <Dialog
                    open={renameOpen === list.id}
                    onOpenChange={(open) =>
                      setRenameOpen(open ? list.id : null)
                    }
                  >
                    <DialogTrigger render={<Button variant="ghost" size="sm" />}>
                      Rename
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Rename List</DialogTitle>
                      </DialogHeader>
                      <form action={renameList} className="flex flex-col gap-4">
                        <input type="hidden" name="listId" value={list.id} />
                        <Input
                          name="name"
                          defaultValue={list.name}
                          required
                          autoFocus
                        />
                        <Button type="submit">Save</Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                  <form action={deleteList}>
                    <input type="hidden" name="listId" value={list.id} />
                    <Button variant="destructive" size="sm" type="submit">
                      Delete
                    </Button>
                  </form>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
