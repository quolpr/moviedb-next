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
        <DialogTrigger
          render={
            <Button className="mb-8 h-12 px-6 text-base" />
          }
        >
          + New List
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">Create New List</DialogTitle>
          </DialogHeader>
          <form action={createList} className="flex flex-col gap-5 mt-2">
            <Input
              name="name"
              placeholder="List name"
              required
              autoFocus
              className="h-12 text-base px-4"
            />
            <Button
              type="submit"
              className="h-12 text-base"
            >
              Create
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {lists.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-xl text-muted-foreground mb-2">No lists yet</p>
          <p className="text-muted-foreground/70">Create your first curated collection.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {lists.map((list) => (
            <Card
              key={list.id}
              className="group transition-all duration-300 hover:border-border hover:shadow-lg"
            >
              <CardHeader className="flex flex-row items-center justify-between p-6">
                <Link href={`/list/${list.id}`} className="flex-1">
                  <CardTitle className="text-xl font-semibold">
                    {list.name}
                  </CardTitle>
                  <CardDescription className="text-base mt-1">
                    {list.isPublic ? "Public" : "Private"} &middot;{" "}
                    {new Date(list.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </CardDescription>
                </Link>
                <div className="flex items-center gap-3">
                  <Dialog
                    open={renameOpen === list.id}
                    onOpenChange={(open) =>
                      setRenameOpen(open ? list.id : null)
                    }
                  >
                    <DialogTrigger
                      render={
                        <Button variant="ghost" className="text-base">
                          Rename
                        </Button>
                      }
                    />
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle className="font-heading text-2xl">Rename List</DialogTitle>
                      </DialogHeader>
                      <form action={renameList} className="flex flex-col gap-5 mt-2">
                        <input type="hidden" name="listId" value={list.id} />
                        <Input
                          name="name"
                          defaultValue={list.name}
                          required
                          autoFocus
                          className="h-12 text-base px-4"
                        />
                        <Button
                          type="submit"
                          className="h-12 text-base"
                        >
                          Save
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                  <form action={deleteList}>
                    <input type="hidden" name="listId" value={list.id} />
                    <Button variant="destructive" className="text-base" type="submit">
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
