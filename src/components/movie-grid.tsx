"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fetchMoviePage } from "@/lib/actions/lists";
import type { EnrichedMovieResult } from "@/lib/movie-details";

function kpUrl(val: string) {
  return `https://www.kinopoisk.ru/index.php?kp_query=${encodeURIComponent(val)}`;
}

export function MovieGrid({
  initialMovies,
  listId,
  hasMore: initialHasMore,
  directors,
  yearFrom,
  yearTo,
}: {
  initialMovies: EnrichedMovieResult[];
  listId: string;
  hasMore: boolean;
  directors: string[];
  yearFrom: number | null;
  yearTo: number | null;
}) {
  const [movies, setMovies] = useState(initialMovies);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const pageRef = useRef(1);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMountedRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    setMovies(initialMovies);
    setHasMore(initialHasMore);
    pageRef.current = 1;
  }, [initialHasMore, initialMovies]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);

    void fetchMoviePage(listId, 0, {
      directors,
      yearFrom,
      yearTo,
    })
      .then((result) => {
        if (requestIdRef.current !== requestId) return;
        setMovies(result.movies);
        setHasMore(result.hasMore);
        pageRef.current = 1;
      })
      .finally(() => {
        if (requestIdRef.current === requestId) {
          setLoading(false);
        }
      });
  }, [directors, listId, yearFrom, yearTo]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);

    try {
      const result = await fetchMoviePage(listId, pageRef.current, {
        directors,
        yearFrom,
        yearTo,
      });

      setMovies((prev) => [...prev, ...result.movies]);
      setHasMore(result.hasMore);
      pageRef.current += 1;
    } finally {
      setLoading(false);
    }
  }, [directors, hasMore, listId, loading, yearFrom, yearTo]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: "200px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore]);

  if (movies.length === 0) {
    return (
      <div className="text-center py-20">
        <p className="text-xl text-muted-foreground mb-2">No movies found</p>
        <p className="text-muted-foreground/70">
          Try adding directors and adjusting the year range.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="grid grid-cols-1 gap-6 px-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {movies.map((movie) => {
          const tmdb = movie.tmdb;
          const rating = movie.rating ?? 0;
          const ratingDisplay = Number(rating).toFixed(1);

          return (
            <Card
              key={`${movie.title_id}-${movie.names}`}
              className="group flex flex-col overflow-hidden transition-shadow duration-300 hover:border-border hover:shadow-2xl"
            >
              <div className="relative aspect-[2/3]">
                {tmdb?.poster_path ? (
                  <Image
                    src={`/api/image${tmdb.poster_path}`}
                    alt={`Poster for ${movie.primary_title}`}
                    fill
                    sizes="(min-width: 1024px) 20vw, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-muted text-sm text-muted-foreground/60">
                    No poster
                  </div>
                )}
                <div className="absolute top-2 right-2">
                  <Badge
                    variant="secondary"
                    className={`px-2.5 py-0.5 text-sm font-bold backdrop-blur-md shadow-sm ${
                      rating >= 6.5
                        ? "border-emerald-500/40 bg-emerald-600/90 text-white"
                        : "border-border/50 bg-background/80"
                    }`}
                  >
                    {ratingDisplay}
                  </Badge>
                </div>
              </div>
              <CardContent className="flex flex-col p-4">
                <a
                  href={kpUrl(movie.primary_title)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <h3 className="mb-1 line-clamp-2 text-lg font-semibold leading-snug">
                    {movie.primary_title}
                  </h3>
                </a>
                <div className="mt-auto flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <div className="mb-auto font-medium">{movie.premiered}</div>
                  {movie.directors.length > 0 && (
                    <div className="ml-auto flex flex-col text-right">
                      {movie.directors.map((director) => (
                        <a
                          key={director}
                          href={kpUrl(director)}
                          target="_blank"
                          rel="noreferrer"
                          className="transition-colors hover:text-foreground"
                        >
                          {director}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                {tmdb?.overview && (
                  <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {tmdb.overview}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-8">
          {loading && (
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-gold" />
          )}
        </div>
      )}
    </div>
  );
}
