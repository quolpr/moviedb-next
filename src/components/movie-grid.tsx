"use client";

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

type MovieResult = {
  title_id: string;
  primary_title: string;
  original_title: string;
  premiered: number;
  genres: string | null;
  rating: number;
  votes: number;
  name: string;
  category: string;
  original_type: string;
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

export function MovieGrid({ movies }: { movies: MovieResult[] }) {
  const [tmdbData, setTmdbData] = useState<Record<string, TMDBData>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (movies.length === 0) return;

    const ids = [...new Set(movies.map((m) => m.title_id))];

    // Fetch in batches of 20
    async function fetchAll() {
      setLoading(true);
      const result: Record<string, TMDBData> = {};

      for (let i = 0; i < ids.length; i += 20) {
        const batch = ids.slice(i, i + 20);
        try {
          const res = await fetch(`/api/find?ids=${batch.join(",")}`);
          const data: TMDBData[] = await res.json();
          for (const item of data) {
            result[item.imdb_id] = item;
          }
        } catch (err) {
          console.error("Error fetching TMDB data:", err);
        }
      }

      setTmdbData(result);
      setLoading(false);
    }

    fetchAll();
  }, [movies]);

  if (movies.length === 0) {
    return (
      <p className="text-muted-foreground text-center py-12">
        No movies found. Try adding directors and adjusting the year range.
      </p>
    );
  }

  return (
    <div className="w-full">
      {loading && (
        <p className="text-center text-muted-foreground py-4">
          Loading movie details...
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {movies.map((movie) => {
          const tmdb = tmdbData[movie.title_id];
          const rating = movie.rating ? movie.rating / 10 : 0;

          return (
            <Card key={`${movie.title_id}-${movie.name}`} className="overflow-hidden flex flex-col">
              <CardHeader className="p-0">
                <div className="aspect-[2/3] relative">
                  {tmdb?.poster_path ? (
                    <img
                      src={`/api/image${tmdb.poster_path}`}
                      alt={`Poster for ${movie.primary_title}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center text-muted-foreground text-sm">
                      {loading ? "Loading..." : "No poster"}
                    </div>
                  )}
                  <div className="absolute top-2 right-2">
                    <Badge
                      variant="secondary"
                      className={`opacity-90 ${
                        rating >= 6.5
                          ? "bg-green-700 text-white hover:bg-green-800"
                          : ""
                      }`}
                    >
                      {rating.toFixed(1)}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-3 flex-grow flex flex-col">
                <a
                  href={kpUrl(movie.primary_title)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <h3 className="text-sm font-semibold line-clamp-2 mb-1 hover:underline">
                    {movie.primary_title}
                  </h3>
                </a>
                <div className="text-xs text-muted-foreground flex items-center justify-between gap-2 mt-auto">
                  <span>{movie.premiered}</span>
                  <a
                    href={kpUrl(movie.name)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-right truncate"
                  >
                    {movie.name}
                  </a>
                </div>
              </CardContent>
              {tmdb?.overview && (
                <>
                  <Separator />
                  <CardFooter className="p-3">
                    <p className="text-xs line-clamp-3 text-muted-foreground">
                      {tmdb.overview}
                    </p>
                  </CardFooter>
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
