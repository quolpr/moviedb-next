"use client";

import { useState, useTransition } from "react";
import { Search, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { DirectorSearch } from "@/components/director-search";
import {
  updateListSettings,
  updateListDirectors,
  searchMovies,
} from "@/lib/actions/lists";
import type { MovieResult } from "@/lib/queries/movies";

type ListControlsProps = {
  listId: string;
  directors: string[];
  isPublic: boolean;
  yearFrom: number | null;
  yearTo: number | null;
  readOnly?: boolean;
  onSearchResults: (movies: MovieResult[], hasMore: boolean) => void;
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
  directors: initialDirectors,
  isPublic: initialPublic,
  yearFrom: initialYearFrom,
  yearTo: initialYearTo,
  readOnly,
  onSearchResults,
}: ListControlsProps) {
  const currentYear = new Date().getFullYear();

  const initialFilters: FilterState = {
    directors: initialDirectors,
    yearFrom: initialYearFrom ?? minYear,
    yearTo: initialYearTo ?? currentYear,
  };

  const [directors, setDirectors] = useState(initialDirectors);
  const [yearRange, setYearRange] = useState([
    initialFilters.yearFrom,
    initialFilters.yearTo,
  ]);
  const [yearFromText, setYearFromText] = useState(String(initialFilters.yearFrom));
  const [yearToText, setYearToText] = useState(String(initialFilters.yearTo));

  function updateYearRange(next: number[]) {
    setYearRange(next);
    setYearFromText(String(next[0]));
    setYearToText(String(next[1]));
  }

  // Track what was last searched and last saved
  const [searchedFilters, setSearchedFilters] = useState(initialFilters);
  const [savedFilters, setSavedFilters] = useState(initialFilters);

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

  function handleSearch() {
    const snapshot = { ...currentFilters };
    startSearchTransition(async () => {
      const result = await searchMovies(
        snapshot.directors,
        snapshot.yearFrom === minYear ? null : snapshot.yearFrom,
        snapshot.yearTo === currentYear ? null : snapshot.yearTo,
      );
      onSearchResults(result.movies, result.hasMore);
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
    });
  }

  function handleTogglePublic(checked: boolean) {
    setIsPublic(checked);
    startPublicTransition(async () => {
      await updateListSettings(listId, { isPublic: checked });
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
          />
        </div>

        <div>
          <Label className="text-base font-medium mb-3 block">Year Range</Label>
          <div className="flex items-center gap-3 mb-3">
            <input
              type="text"
              inputMode="numeric"
              value={yearFromText}
              onChange={(e) => setYearFromText(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => {
                const v = Number(yearFromText);
                if (!isNaN(v) && v >= minYear && v <= yearRange[1]) {
                  updateYearRange([v, yearRange[1]]);
                } else {
                  setYearFromText(String(yearRange[0]));
                }
              }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="h-8 w-[4.5rem] rounded-md border border-input bg-transparent px-2 text-sm tabular-nums text-center outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <div className="flex-1 px-1">
              <Slider
                value={yearRange}
                onValueChange={(v) =>
                  updateYearRange(Array.isArray(v) ? [...v] : [v])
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
                const v = Number(yearToText);
                if (!isNaN(v) && v >= yearRange[0] && v <= currentYear) {
                  updateYearRange([yearRange[0], v]);
                } else {
                  setYearToText(String(yearRange[1]));
                }
              }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="h-8 w-[4.5rem] rounded-md border border-input bg-transparent px-2 text-sm tabular-nums text-center outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <Button
          onClick={handleSearch}
          disabled={!hasUnsearchedChanges || isSearching}
          className="h-12 text-base flex-1"
        >
          <Search className="size-4" />
          {isSearching ? "Searching..." : "Search"}
        </Button>
        {!readOnly && (
          <Button
            onClick={handleSave}
            disabled={!hasUnsavedChanges || isSaving}
            variant="outline"
            className="h-12 text-base flex-1"
          >
            <Save className="size-4" />
            {isSaving ? "Saving..." : "Save"}
          </Button>
        )}
      </div>

      {!readOnly && (
        <div className="flex items-center gap-3 cursor-pointer">
          <Switch
            id="isPublic"
            checked={isPublic}
            onCheckedChange={handleTogglePublic}
            disabled={isPublicPending}
          />
          <Label htmlFor="isPublic" className="text-base cursor-pointer">
            Public list
          </Label>
        </div>
      )}
    </div>
  );
}
