"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { DirectorSearch } from "@/components/director-search";
import {
  updateListSettings,
  updateListDirectors,
} from "@/lib/actions/lists";

type ListControlsProps = {
  listId: string;
  savedDirectors: string[];
  currentDirectors: string[];
  isPublic: boolean;
  savedYearFrom: number | null;
  savedYearTo: number | null;
  currentYearFrom: number | null;
  currentYearTo: number | null;
  readOnly?: boolean;
};

type FilterState = {
  directors: string[];
  yearFrom: number;
  yearTo: number;
};

function filtersEqual(a: FilterState, b: FilterState) {
  return (
    a.yearFrom === b.yearFrom &&
    a.yearTo === b.yearTo &&
    a.directors.length === b.directors.length &&
    a.directors.every((d, i) => d === b.directors[i])
  );
}

const minYear = 1874;

export function ListControls({
  listId,
  savedDirectors,
  currentDirectors,
  isPublic: initialPublic,
  savedYearFrom,
  savedYearTo,
  currentYearFrom,
  currentYearTo,
  readOnly,
}: ListControlsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const currentYear = new Date().getFullYear();

  const initialFilters: FilterState = {
    directors: currentDirectors,
    yearFrom: currentYearFrom ?? minYear,
    yearTo: currentYearTo ?? currentYear,
  };

  const persistedFilters: FilterState = {
    directors: savedDirectors,
    yearFrom: savedYearFrom ?? minYear,
    yearTo: savedYearTo ?? currentYear,
  };

  const [directors, setDirectors] = useState(currentDirectors);
  const [yearRange, setYearRange] = useState([
    initialFilters.yearFrom,
    initialFilters.yearTo,
  ]);
  const [yearFromText, setYearFromText] = useState(String(initialFilters.yearFrom));
  const [yearToText, setYearToText] = useState(String(initialFilters.yearTo));
  const [searchedFilters, setSearchedFilters] = useState(initialFilters);
  const [savedFilters, setSavedFilters] = useState(persistedFilters);
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [isPublicPending, startPublicTransition] = useTransition();
  const [isSearching, startSearchTransition] = useTransition();
  const [isSaving, startSaveTransition] = useTransition();

  const currentFilters: FilterState = {
    directors,
    yearFrom: yearRange[0],
    yearTo: yearRange[1],
  };

  const hasUnsearchedChanges = !filtersEqual(currentFilters, searchedFilters);
  const hasUnsavedChanges = !filtersEqual(currentFilters, savedFilters);

  function updateYearRange(next: number[]) {
    setYearRange(next);
    setYearFromText(String(next[0]));
    setYearToText(String(next[1]));
  }

  function buildSearchUrl(filters: FilterState) {
    const params = new URLSearchParams();

    for (const director of filters.directors) {
      params.append("director", director);
    }

    if (filters.yearFrom !== minYear) {
      params.set("yearFrom", String(filters.yearFrom));
    }

    if (filters.yearTo !== currentYear) {
      params.set("yearTo", String(filters.yearTo));
    }

    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function handleSearch() {
    const snapshot = { ...currentFilters };
    startSearchTransition(async () => {
      router.push(buildSearchUrl(snapshot));
      setSearchedFilters(snapshot);
    });
  }

  function handleSave() {
    const snapshot = { ...currentFilters };
    startSaveTransition(async () => {
      await updateListSettings(listId, {
        yearFrom: snapshot.yearFrom === minYear ? null : snapshot.yearFrom,
        yearTo: snapshot.yearTo === currentYear ? null : snapshot.yearTo,
      });
      await updateListDirectors(listId, snapshot.directors);
      setSavedFilters(snapshot);
      setSearchedFilters(snapshot);
      router.replace(pathname);
      router.refresh();
    });
  }

  function handleTogglePublic(checked: boolean) {
    setIsPublic(checked);
    startPublicTransition(async () => {
      await updateListSettings(listId, { isPublic: checked });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-5">
        <div>
          <Label className="mb-3 block text-base font-medium">Directors</Label>
          <DirectorSearch
            directors={directors}
            onDirectorsChange={setDirectors}
          />
        </div>

        <div>
          <Label className="mb-3 block text-base font-medium">Year Range</Label>
          <div className="mb-3 flex items-center gap-3">
            <input
              type="text"
              inputMode="numeric"
              value={yearFromText}
              onChange={(e) => setYearFromText(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => {
                const value = Number(yearFromText);
                if (!Number.isNaN(value) && value >= minYear && value <= yearRange[1]) {
                  updateYearRange([value, yearRange[1]]);
                } else {
                  setYearFromText(String(yearRange[0]));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-8 w-[4.5rem] rounded-md border border-input bg-transparent px-2 text-center text-sm tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <div className="flex-1 px-1">
              <Slider
                value={yearRange}
                onValueChange={(value) =>
                  updateYearRange(Array.isArray(value) ? [...value] : [value])
                }
                min={minYear}
                max={currentYear}
                step={1}
              />
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={yearToText}
              onChange={(e) => setYearToText(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => {
                const value = Number(yearToText);
                if (!Number.isNaN(value) && value >= yearRange[0] && value <= currentYear) {
                  updateYearRange([yearRange[0], value]);
                } else {
                  setYearToText(String(yearRange[1]));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-8 w-[4.5rem] rounded-md border border-input bg-transparent px-2 text-center text-sm tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <Button
          onClick={handleSearch}
          disabled={!hasUnsearchedChanges || isSearching}
          className="h-12 flex-1 text-base"
        >
          <Search className="size-4" />
          {isSearching ? "Searching..." : "Search"}
        </Button>
        {!readOnly && (
          <Button
            onClick={handleSave}
            disabled={!hasUnsavedChanges || isSaving}
            variant="outline"
            className="h-12 flex-1 text-base"
          >
            <Save className="size-4" />
            {isSaving ? "Saving..." : "Save"}
          </Button>
        )}
      </div>

      {!readOnly && (
        <div className="flex cursor-pointer items-center gap-3">
          <Switch
            id="isPublic"
            checked={isPublic}
            onCheckedChange={handleTogglePublic}
            disabled={isPublicPending}
          />
          <Label htmlFor="isPublic" className="cursor-pointer text-base">
            Public list
          </Label>
        </div>
      )}
    </div>
  );
}
