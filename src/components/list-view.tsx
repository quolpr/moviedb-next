"use client";

import { useState } from "react";
import { ListControls } from "@/components/list-controls";
import { MovieGrid } from "@/components/movie-grid";
import type { EnrichedMovieResult } from "@/lib/movie-details";

type ListViewProps = {
  listId: string;
  savedDirectors: string[];
  currentDirectors: string[];
  isPublic: boolean;
  savedYearFrom: number | null;
  savedYearTo: number | null;
  currentYearFrom: number | null;
  currentYearTo: number | null;
  readOnly: boolean;
  initialMovies: EnrichedMovieResult[];
  initialHasMore: boolean;
};

export function ListView({
  listId,
  savedDirectors,
  currentDirectors,
  isPublic,
  savedYearFrom,
  savedYearTo,
  currentYearFrom,
  currentYearTo,
  readOnly,
  initialMovies,
  initialHasMore,
}: ListViewProps) {
  const [activeDirectors, setActiveDirectors] = useState(currentDirectors);
  const [activeYearFrom, setActiveYearFrom] = useState(currentYearFrom);
  const [activeYearTo, setActiveYearTo] = useState(currentYearTo);

  const controlsKey = [
    savedDirectors.join("|"),
    currentDirectors.join("|"),
    String(isPublic),
    savedYearFrom ?? "",
    savedYearTo ?? "",
    currentYearFrom ?? "",
    currentYearTo ?? "",
  ].join(":");

  function handleSearch(filters: {
    directors: string[];
    yearFrom: number;
    yearTo: number;
  }) {
    setActiveDirectors(filters.directors);
    setActiveYearFrom(filters.yearFrom);
    setActiveYearTo(filters.yearTo);
  }

  return (
    <>
      <div className="px-6 mb-10">
        <div className="max-w-xl mx-auto">
          <ListControls
            key={controlsKey}
            listId={listId}
            savedDirectors={savedDirectors}
            currentDirectors={currentDirectors}
            isPublic={isPublic}
            savedYearFrom={savedYearFrom}
            savedYearTo={savedYearTo}
            currentYearFrom={currentYearFrom}
            currentYearTo={currentYearTo}
            readOnly={readOnly}
            onSearch={handleSearch}
          />
        </div>
      </div>

      <MovieGrid
        initialMovies={initialMovies}
        listId={listId}
        hasMore={initialHasMore}
        directors={activeDirectors}
        yearFrom={activeYearFrom}
        yearTo={activeYearTo}
      />
    </>
  );
}
