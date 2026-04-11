"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fetchMoviePage } from "@/lib/actions/lists";

type MovieResult = {
  title_id: string;
  primary_title: string;
  original_title: string;
  premiered: number;
  genres: string | null;
  rating: number;
  votes: number;
  names: string;
  display_type: string;
  type: string;
};

type TMDBData = {
  imdb_id: string;
  type: string;
  poster_path?: string;
  overview?: string;
  title?: string;
  name?: string;
  vote_average?: number;
  crew?: { type: string; name: string; id: string }[];
  imdb_rating?: number;
};

function kpUrl(val: string) {
  return `https://www.kinopoisk.ru/index.php?kp_query=${encodeURIComponent(val)}`;
}

export function MovieGrid({
  initialMovies,
  listId,
  hasMore: initialHasMore,
}: {
  initialMovies: MovieResult[];
  listId: string;
  hasMore: boolean;
}) {
  const [movies, setMovies] = useState(initialMovies);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [tmdbData, setTmdbData] = useState<Record<string, TMDBData>>({});
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const pageRef = useRef(1);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset when initialMovies change (e.g. after revalidation)
  useEffect(() => {
    setMovies(initialMovies);
    setHasMore(initialHasMore);
    pageRef.current = 1;
  }, [initialMovies, initialHasMore]);

  useEffect(() => {
    if (movies.length === 0) return;

    const ids = [...new Set(movies.map((m) => m.title_id))];

    // Fetch in batches of 20
    async function fetchAll() {
      setTmdbLoading(true);

      for (let i = 0; i < ids.length; i += 20) {
        const batch = ids.slice(i, i + 20);
        try {
          const res = await fetch(`/api/find?ids=${batch.join(",")}`);
          const data: TMDBData[] = await res.json();
          setTmdbData((prev) => {
            const next = { ...prev };
            for (const item of data) {
              next[item.imdb_id] = item;
            }
            return next;
          });
        } catch (err) {
          console.error("Error fetching TMDB data:", err);
        }
      }

      setTmdbLoading(false);
    }

    fetchAll();
  }, [movies]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);

    const result = await fetchMoviePage(listId, pageRef.current);
    setMovies((prev) => [...prev, ...result.movies]);
    setHasMore(result.hasMore);
    pageRef.current += 1;

    setLoading(false);
  }, [loading, hasMore, listId]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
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

  const getDirectors = (tmdb: TMDBData | undefined, fallbackNames: string) => {
    if (!tmdb?.crew) return fallbackNames.split(",");
    let dirs = tmdb.crew
      .filter((m) => m.type === "director")
      .map((d) => d.name);
    if (dirs.length === 0)
      dirs = tmdb.crew.filter((m) => m.type === "writer").map((d) => d.name);
    if (dirs.length === 0) return fallbackNames.split(",");
    return dirs;
  };

  return (
    <div className="w-full space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 px-6">
        {movies.map((movie) => {
          const tmdb = tmdbData[movie.title_id];
          const rating = movie.rating ?? 0;
          const ratingDisplay = Number(rating).toFixed(1);
          const directors = getDirectors(tmdb, movie.names);

          return (
            <Card
              key={`${movie.title_id}-${movie.names}`}
              className="overflow-hidden flex flex-col group transition-shadow duration-300 hover:shadow-2xl hover:border-border"
            >
              <div className="aspect-[2/3] relative">
                {tmdb?.poster_path ? (
                  <img
                    src={`/api/image${tmdb.poster_path}`}
                    alt={`Poster for ${movie.primary_title}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-muted flex items-center justify-center text-muted-foreground/60 text-sm">
                    {tmdbLoading ? "Loading..." : "No poster"}
                  </div>
                )}
                <div className="absolute top-2 right-2">
                  <Badge
                    variant="secondary"
                    className={`text-sm font-bold px-2.5 py-0.5 backdrop-blur-md shadow-sm ${
                      rating >= 6.5
                        ? "bg-emerald-600/90 text-white border-emerald-500/40"
                        : "bg-background/80 border-border/50"
                    }`}
                  >
                    {ratingDisplay}
                  </Badge>
                </div>
              </div>
              <CardContent className="p-4 flex flex-col">
                <a
                  href={kpUrl(movie.primary_title)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <h3 className="text-lg font-semibold line-clamp-2 mb-1 leading-snug">
                    {movie.primary_title}
                  </h3>
                </a>
                <div className="text-sm text-muted-foreground flex items-center justify-center gap-2 mt-auto">
                  <div className="mb-auto font-medium">{movie.premiered}</div>
                  {directors.length > 0 && (
                    <div className="ml-auto flex flex-col text-right">
                      {directors.map((director) => (
                        <a
                          key={director}
                          href={kpUrl(director)}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-foreground transition-colors"
                        >
                          {director}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                {tmdb?.overview && (
                  <p className="text-sm line-clamp-3 text-muted-foreground mt-4 leading-relaxed">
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
