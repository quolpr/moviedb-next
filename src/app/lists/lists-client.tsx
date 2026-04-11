"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createList, renameList } from "@/lib/actions/lists";

export function NewListDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="mb-8 h-12 px-6 text-base" />}>
        + New List
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">
            Create New List
          </DialogTitle>
        </DialogHeader>
        <form action={createList} className="mt-2 flex flex-col gap-5">
          <Input
            name="name"
            placeholder="List name"
            required
            autoFocus
            className="h-12 px-4 text-base"
          />
          <Button type="submit" className="h-12 text-base">
            Create
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RenameListDialog({
  listId,
  name,
}: {
  listId: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
        <form action={renameList} className="mt-2 flex flex-col gap-5">
          <input type="hidden" name="listId" value={listId} />
          <Input
            name="name"
            defaultValue={name}
            required
            autoFocus
            className="h-12 px-4 text-base"
          />
          <Button type="submit" className="h-12 text-base">
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
