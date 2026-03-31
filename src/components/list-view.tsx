"use client";

import { useState } from "react";
import { ListControls } from "@/components/list-controls";
import { MovieGrid } from "@/components/movie-grid";
import type { MovieResult } from "@/lib/queries/movies";

type ListViewProps = {
  listId: string;
  directors: string[];
  isPublic: boolean;
  yearFrom: number | null;
  yearTo: number | null;
  readOnly: boolean;
  initialMovies: MovieResult[];
  initialHasMore: boolean;
};

export function ListView({
  listId,
  directors,
  isPublic,
  yearFrom,
  yearTo,
  readOnly,
  initialMovies,
  initialHasMore,
}: ListViewProps) {
  const [movies, setMovies] = useState(initialMovies);
  const [hasMore, setHasMore] = useState(initialHasMore);

  return (
    <>
      <div className="px-6 mb-10">
        <div className="max-w-xl mx-auto">
          <ListControls
            listId={listId}
            directors={directors}
            isPublic={isPublic}
            yearFrom={yearFrom}
            yearTo={yearTo}
            readOnly={readOnly}
            onSearchResults={(m, more) => {
              setMovies(m);
              setHasMore(more);
            }}
          />
        </div>
      </div>

      <MovieGrid initialMovies={movies} listId={listId} hasMore={hasMore} />
    </>
  );
}
