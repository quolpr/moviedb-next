"use client";

import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DirectorSearch } from "@/components/director-search";
import { updateListSettings, updateListDirectors } from "@/lib/actions/lists";

type ListControlsProps = {
  listId: string;
  directors: string[];
  isPublic: boolean;
  yearFrom: number | null;
  yearTo: number | null;
  readOnly?: boolean;
};

export function ListControls({
  listId,
  directors: initialDirectors,
  isPublic: initialPublic,
  yearFrom: initialYearFrom,
  yearTo: initialYearTo,
  readOnly,
}: ListControlsProps) {
  const [directors, setDirectors] = useState(initialDirectors);
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [yearFrom, setYearFrom] = useState(initialYearFrom?.toString() ?? "");
  const [yearTo, setYearTo] = useState(initialYearTo?.toString() ?? "");
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    startTransition(async () => {
      await updateListSettings(listId, {
        isPublic,
        yearFrom: yearFrom ? parseInt(yearFrom) : null,
        yearTo: yearTo ? parseInt(yearTo) : null,
      });
      await updateListDirectors(listId, directors);
    });
  }

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-5">
        <div>
          <Label className="text-base font-medium mb-3 block">Directors</Label>
          <DirectorSearch
            directors={directors}
            onDirectorsChange={setDirectors}
            disabled={readOnly}
          />
        </div>

        <div className="flex gap-5">
          <div className="flex-1">
            <Label htmlFor="yearFrom" className="text-base font-medium mb-3 block">
              Year From
            </Label>
            <Input
              id="yearFrom"
              type="number"
              placeholder="e.g. 2014"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              disabled={readOnly}
              className="h-12 text-base px-4"
            />
          </div>
          <div className="flex-1">
            <Label htmlFor="yearTo" className="text-base font-medium mb-3 block">
              Year To
            </Label>
            <Input
              id="yearTo"
              type="number"
              placeholder="e.g. 2024"
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              disabled={readOnly}
              className="h-12 text-base px-4"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Switch
            id="isPublic"
            checked={isPublic}
            onCheckedChange={setIsPublic}
            disabled={readOnly}
          />
          <Label htmlFor="isPublic" className="text-base">Public list</Label>
        </div>
      </div>

      {!readOnly && (
        <Button
          onClick={handleSave}
          disabled={isPending}
          className="h-12 text-base"
        >
          {isPending ? "Saving..." : "Apply & Search"}
        </Button>
      )}
    </div>
  );
}
