I need new app based on previous implementation.

I liked previous implementation, but basically I was using this query:

```
WITH director_list AS (
  SELECT 'David Lynch' AS name UNION ALL
  SELECT 'Christopher Nolan' UNION ALL
  SELECT 'Guy Ritchie' UNION ALL
  SELECT 'Paul Thomas Anderson' UNION ALL
  SELECT 'Martin Scorsese' UNION ALL
  SELECT 'Denis Villeneuve' UNION ALL
  SELECT 'Quentin Tarantino' UNION ALL
  SELECT 'Bong Joon Ho' UNION ALL
  SELECT 'Sam Mendes' UNION ALL
  SELECT 'Ari Aster' UNION ALL
  SELECT 'Anthony Russo' UNION ALL
  SELECT 'Peter Jackson' UNION ALL
  SELECT 'Greta Gerwig' UNION ALL
  SELECT 'Steven Spielberg' UNION ALL
  SELECT 'Luca Guadagnino' UNION ALL
  SELECT 'Ridley Scott' UNION ALL
  SELECT 'Jordan Peele' UNION ALL
  SELECT 'Robert Schwentke' UNION ALL
  SELECT 'Joel Coen' UNION ALL
  SELECT 'Martin McDonagh' UNION ALL
  SELECT 'Edgar Wright' UNION ALL
  SELECT 'Wes Anderson' UNION ALL
  SELECT 'Guillermo del Toro' UNION ALL
  SELECT 'David Fincher' UNION ALL
  SELECT 'Alfonso Cuarón' UNION ALL
  SELECT 'Alejandro G. Iñárritu' UNION ALL
  SELECT 'Damien Chazelle' UNION ALL
  SELECT 'Adam McKay' UNION ALL
  SELECT 'Ethan Coen' UNION ALL
  SELECT 'Barry Jenkins' UNION ALL
  SELECT 'Michael Mann' UNION ALL
  SELECT 'Sofia Coppola' UNION ALL
  SELECT 'Yorgos Lanthimos' UNION ALL
  SELECT 'Daniel Scheinert' UNION ALL
  SELECT 'Daniel Kwan' UNION ALL
  SELECT 'Joseph Russo' UNION ALL
  SELECT 'Spike Jonze' UNION ALL
  SELECT 'Vince Gilligan' UNION ALL
  SELECT 'Mel Gibson' UNION ALL
  SELECT 'Pete Docter' UNION ALL
  SELECT 'Jon S. Baird' UNION ALL
  SELECT 'Lee Unkrich' UNION ALL
  SELECT 'Adrian Molina' UNION ALL
  SELECT 'Brady Corbet' UNION ALL
  SELECT 'Tom Hooper'
)
SELECT DISTINCT
  t.title_id,
  CASE 
    WHEN t.type IN ('movie', 'short', 'tvMovie', 'video') THEN 'Film'
    WHEN t.type IN ('tvSeries', 'tvMiniSeries', 'tvSpecial', 'tvShort', 'tvPilot') THEN 'TV Series'
    WHEN t.type = 'videoGame' THEN 'Video Game'
    ELSE t.type
  END AS category,
  t.type AS original_type,
  t.primary_title,
  t.original_title,
  t.premiered,
  t.ended,
  t.genres,
  r.rating,
  r.votes,
  dl.name
FROM 
  director_list dl
JOIN people p ON dl.name = p.name
JOIN crew c ON p.person_id = c.person_id
JOIN titles t ON c.title_id = t.title_id
LEFT JOIN ratings r ON t.title_id = r.title_id
WHERE 
    (c.category = 'director' OR c.category = 'writer')
  AND t.type != 'tvEpisode'
  AND r.rating NOT NULL
  AND premiered >= 2014
  AND votes > 1000
ORDER BY 
  dl.name, r.rating DESC;
```

And was changing only `premiere`, and `director_list`

You will need to write app with react server components that will have:

1. Basic login/signup. Just use bcrypt
2. After signin/signup I should see page of all my lists
3. I should be able to create new list with name specified in popup. Also, I should be able to delete list and rename list. THis is /lists page
4. After list creation it should be rediected to /list/<uuid>. At this page 
   I want to able to specify director list(multiselect input with showing results as typing. U can use shadcn components I think. WHile user type show 10 best matching directors, load them from backend)
5. Ability to specify year range
6. Ability to toggle list to be private or public.
7. When unathued user open list, and it's public - use should see all input, but not be able to change it. If prive - user will not be able to see it at all.


Here is my previous imlementation of backend on go. Everyhting is important here -
tmdb caching, proxy. Port it carefully.



```
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/ioutil"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"runtime/debug"
	"strings"
	"syscall"
	"time"

	_ "github.com/ncruces/go-sqlite3"
	_ "github.com/ncruces/go-sqlite3/driver"
	_ "github.com/ncruces/go-sqlite3/embed"
	"github.com/rs/cors"
	"golang.org/x/net/proxy"
	"golang.org/x/sync/errgroup"
)

var (
	httpTimeout      = 3 * time.Second  //nolint:gochecknoglobals
	shutdownTimeout  = 10 * time.Second //nolint:gochecknoglobals
	maxQueryExecTime = 10 * time.Second //nolint:gochecknoglobals

	ErrNotAllowed = errors.New("method not allowed")
	ErrIDsMissing = errors.New("missing 'ids' parameter")
)

const (
	primaryDBPath = "./dbs/imdb.db"
	cacheDBPath   = "./dbs/cache.db"
	port          = 80
	tmdbAPIKey    = "1dc4498dc0b2499a99bc4333dca2f7b2" //nolint:gosec
	tmdbAPIURL    = "https://api.themoviedb.org/3/find/%s?api_key=%s&external_source=imdb_id&language=%s"
	baseImageURL  = "https://image.tmdb.org/t/p/w500/"
	maxParallel   = 10
	defaultLang   = "en"

	proxyAddress = "<configured-proxy-address>"
	proxyUser    = "<configured-proxy-user>"
	proxyPass    = "<configured-proxy-password>"
)

type QueryRequest struct {
	Query string `json:"query"`
}

type FlatResult struct {
	IMDBID string          `json:"imdb_id"` //nolint:tagliatelle
	Type   string          `json:"type"`
	Data   json.RawMessage `json:"-"`
}

func (fr FlatResult) MarshalJSON() ([]byte, error) {
	var m map[string]interface{}
	err := json.Unmarshal(fr.Data, &m)
	if err != nil {
		return nil, err
	}
	m["imdb_id"] = fr.IMDBID
	m["type"] = fr.Type

	return json.Marshal(m)
}

func (fr *FlatResult) UnmarshalJSON(data []byte) error {
	var m map[string]interface{}
	err := json.Unmarshal(data, &m)
	if err != nil {
		return err
	}
	if imdbID, ok := m["imdb_id"].(string); ok {
		fr.IMDBID = imdbID
		delete(m, "imdb_id")
	}
	if typ, ok := m["type"].(string); ok {
		fr.Type = typ
		delete(m, "type")
	}
	fr.Data, err = json.Marshal(m)

	return err
}

type TMDBResponse struct {
	MovieResults     []json.RawMessage `json:"movie_results"`
	PersonResults    []json.RawMessage `json:"person_results"`
	TVResults        []json.RawMessage `json:"tv_results"`
	TVEpisodeResults []json.RawMessage `json:"tv_episode_results"`
	TVSeasonResults  []json.RawMessage `json:"tv_season_results"`
}

// ErrorResponse represents the structure of our error JSON response.
type ErrorResponse struct {
	Error struct {
		Message string `json:"message"`
	} `json:"error"`
}

var (
	logger  *slog.Logger //nolint:gochecknoglobals
	cacheDB *sql.DB      //nolint:gochecknoglobals
)

func main() {
	// Create a root context with cancellation
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Set up signal handling
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	logger = slog.New(slog.NewJSONHandler(os.Stdout, nil))

	var err error
	cacheDB, err = sql.Open("sqlite3", cacheDBPath)
	if err != nil {
		logger.Error("Failed to open cache database", "error", err)
		return
	}
	defer cacheDB.Close()

	dialSocksProxy, err := proxy.SOCKS5("tcp", proxyAddress,
		&proxy.Auth{
			User:     proxyUser,
			Password: proxyPass,
		}, proxy.Direct)
	if err != nil {
		logger.Error("Error connecting to proxy", "error", err)
	}

	tr := &http.Transport{Dial: dialSocksProxy.Dial}
	http.DefaultClient = &http.Client{
		Transport: tr,
	}

	err = createCacheTable(ctx, cacheDB)
	if err != nil {
		logger.Error("Failed to create cache table", "error", err)
		return
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/query", recoverWrapper(handleQueryWrapper))
	mux.HandleFunc("/api/find", recoverWrapper(handleFindWrapper))
	mux.HandleFunc("/api/image/", recoverWrapper(proxyHandler))

	fs := http.FileServer(http.Dir("dist"))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		path := filepath.Clean(r.URL.Path)
		if _, err := os.Stat(filepath.Join("dist", path)); os.IsNotExist(err) {
			http.ServeFile(w, r, filepath.Join("dist", "index.html"))
			return
		}
		fs.ServeHTTP(w, r)
	})

	c := cors.New(cors.Options{
		AllowedOrigins: []string{"*"},
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"*"},
		Debug:          true,
	})

	handler := c.Handler(mux)

	server := &http.Server{
		Addr:              fmt.Sprintf(":%d", port),
		ReadHeaderTimeout: httpTimeout,
		ReadTimeout:       httpTimeout,
		WriteTimeout:      httpTimeout,
		IdleTimeout:       httpTimeout,
		Handler:           handler,
	}

	// Start server in a goroutine
	serverErr := make(chan error, 1)
	go func() {
		logger.Info("Server starting", "port", port)
		serverErr <- server.ListenAndServe()
	}()

	// Wait for shutdown signal
	select {
	case err := <-serverErr:
		logger.Error("Server failed", "error", err)
	case sig := <-sigChan:
		logger.Info("Received shutdown signal", "signal", sig)
	}

	// Create shutdown context with timeout
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer shutdownCancel()

	// Initiate graceful shutdown
	if err := server.Shutdown(shutdownCtx); err != nil {
		logger.Error("Server shutdown failed", "error", err)
	}

	logger.Info("Server stopped")
}

func createCacheTable(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS tmdb_cache (
			imdb_id TEXT,
			type TEXT,
			lang TEXT,
			data TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY (imdb_id, type, lang)
		)
	`)

	return err
}

// sendJSONError is a helper function to send JSON error responses.
func sendJSONError(w http.ResponseWriter, message string, statusCode int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	response := ErrorResponse{}
	response.Error.Message = message

	err := json.NewEncoder(w).Encode(response)
	if err != nil {
		logger.Error("Failed to encode error response", "error", err)
	}
}

func recoverWrapper(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if r := recover(); r != nil {
				logger.Error("Recovered from panic",
					"error", r,
					"stack", string(debug.Stack()),
				)
				sendJSONError(w, "Internal server error", http.StatusInternalServerError)
			}
		}()
		handler(w, r)
	}
}

func handleQueryWrapper(w http.ResponseWriter, r *http.Request) {
	// Create a timeout context
	ctx, cancel := context.WithTimeout(r.Context(), maxQueryExecTime)
	defer cancel()

	// Use errgroup to handle timeout
	g, gCtx := errgroup.WithContext(ctx)

	var queryErr error
	g.Go(func() error {
		// Create a new request with the timeout context
		r = r.WithContext(gCtx)

		queryErr = handleQuery(w, r)
		return queryErr
	})

	// Wait for either completion or timeout
	if err := g.Wait(); err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			logger.Error("Query timeout exceeded", "error", err)
			sendJSONError(w, "Query timeout exceeded (10 seconds)", http.StatusGatewayTimeout)
			return
		}
		logger.Error("Error handling query", "error", queryErr)
		sendJSONError(w, queryErr.Error(), http.StatusInternalServerError)
	}
}

func proxyHandler(w http.ResponseWriter, r *http.Request) {
	// Extract the image name from the URL
	imageName := strings.TrimPrefix(r.URL.Path, "/api/image/")

	// Construct the full URL for the image
	imageURL := baseImageURL + imageName

	logger.Info("Proxying image", "image", imageURL)

	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, imageURL, http.NoBody)
	if err != nil {
		http.Error(w, "Failed to create request", http.StatusInternalServerError)
		return
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		http.Error(w, "Failed to fetch image", http.StatusInternalServerError)
		return
	}
	defer resp.Body.Close()

	// Set cache headers
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable") // Cache for 1 year
	w.Header().Set("Expires", time.Now().AddDate(1, 0, 0).Format(http.TimeFormat))

	// Set the content type header
	w.Header().Set("Content-Type", resp.Header.Get("Content-Type"))

	// Stream the response body back to the client
	_, err = io.Copy(w, resp.Body)
	if err != nil {
		logger.Error("Error streaming response: %v", "error", err)
	}
}

func handleFindWrapper(w http.ResponseWriter, r *http.Request) {
	err := handleFind(w, r)
	if err != nil {
		logger.Error("Error handling find", "error", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
	}
}

func handleQuery(w http.ResponseWriter, r *http.Request) error {
	if r.Method != http.MethodPost {
		return ErrNotAllowed
	}

	var req QueryRequest
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		return fmt.Errorf("invalid request body: %w", err)
	}

	db, err := sql.Open("sqlite3", fmt.Sprintf("file:%s?mode=ro", primaryDBPath))
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}
	defer db.Close()

	rows, err := db.QueryContext(r.Context(), req.Query)
	if err != nil {
		return fmt.Errorf("query execution failed: %w", err)
	}
	defer rows.Close()

	if rows.Err() != nil {
		return fmt.Errorf("query execution failed: %w", rows.Err())
	}

	columns, err := rows.Columns()
	if err != nil {
		return fmt.Errorf("failed to get column names: %w", err)
	}

	var result []map[string]interface{}
	for rows.Next() {
		values := make([]interface{}, len(columns))
		pointers := make([]interface{}, len(columns))
		for i := range values {
			pointers[i] = &values[i]
		}

		if err := rows.Scan(pointers...); err != nil {
			return fmt.Errorf("failed to scan row: %w", err)
		}

		row := make(map[string]interface{})
		for i, column := range columns {
			row[column] = values[i]
		}
		result = append(result, row)
	}

	w.Header().Set("Content-Type", "application/json")

	return json.NewEncoder(w).Encode(result)
}

func handleFind(w http.ResponseWriter, r *http.Request) error {
	ids := r.URL.Query().Get("ids")
	if ids == "" {
		return ErrIDsMissing
	}

	lang := r.URL.Query().Get("lang")
	if lang == "" {
		lang = defaultLang
	}

	idList := strings.Split(ids, ",")
	results := make([][]FlatResult, len(idList))

	g, ctx := errgroup.WithContext(r.Context())
	g.SetLimit(maxParallel)

	for i, id := range idList {
		i, id := i, id
		g.Go(func() error {
			select {
			case <-ctx.Done():
				return ctx.Err()
			default:
				result, err := getOrFetchTMDBData(ctx, cacheDB, id, lang)
				if err != nil {
					return fmt.Errorf("error fetching data for ID %s: %w", id, err)
				}
				// Fetch crew information and IMDB rating
				crew, imdbRating, err := fetchCrewInfoAndRating(ctx, id)
				if err != nil {
					logger.Error("Failed to fetch crew info and rating", "error", err, "id", id)
					// Continue with empty crew and nil rating if there's an error
					crew = []map[string]interface{}{}
					imdbRating = nil
				}

				// Add crew information and IMDB rating to the result
				for j := range result {
					var data map[string]interface{}
					if err := json.Unmarshal(result[j].Data, &data); err != nil {
						return fmt.Errorf("error unmarshaling data for ID %s: %w", id, err)
					}
					data["crew"] = crew
					data["imdb_rating"] = imdbRating
					newData, err := json.Marshal(data)
					if err != nil {
						return fmt.Errorf("error marshaling updated data for ID %s: %w", id, err)
					}
					result[j].Data = json.RawMessage(newData)
				}

				results[i] = result

				return nil
			}
		})
	}

	if err := g.Wait(); err != nil {
		return fmt.Errorf("error in handleFind: %w", err)
	}

	// Flatten the results while maintaining order
	flatResults := make([]FlatResult, 0)
	for _, result := range results {
		flatResults = append(flatResults, result...)
	}

	w.Header().Set("Content-Type", "application/json")

	return json.NewEncoder(w).Encode(flatResults)
}

func getOrFetchTMDBData(ctx context.Context, db *sql.DB, id, lang string) ([]FlatResult, error) {
	var results []FlatResult

	rows, err := db.QueryContext(ctx, "SELECT type, data FROM tmdb_cache WHERE imdb_id = ? AND lang = ?", id, lang)
	if err != nil {
		return nil, fmt.Errorf("failed to query cache: %w", err)
	}
	defer rows.Close()

	if rows.Err() != nil {
		return nil, fmt.Errorf("failed to query cache: %w", rows.Err())
	}

	for rows.Next() {
		var resultType string
		var data []byte
		err = rows.Scan(&resultType, &data)
		if err != nil {
			return nil, err
		}
		results = append(results, FlatResult{IMDBID: id, Type: resultType, Data: json.RawMessage(data)})
	}
	if len(results) > 0 {
		return results, nil
	}

	logger.Info("Fetching data from TMDB due to cache miss", "id", id, "lang", lang)

	url := fmt.Sprintf(tmdbAPIURL, id, tmdbAPIKey, lang)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, http.NoBody)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch from API: %w", err)
	}
	defer resp.Body.Close()

	body, err := ioutil.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response body: %w", err)
	}

	var response TMDBResponse
	err = json.Unmarshal(body, &response)
	if err != nil {
		return nil, fmt.Errorf("failed to unmarshal response: %w", err)
	}

	results = flattenResults(id, response)

	err = cacheResults(ctx, db, lang, results)
	if err != nil {
		logger.Error("Error caching results", "id", id, "lang", lang, "error", err)
	}

	return results, nil
}

func flattenResults(id string, response TMDBResponse) []FlatResult {
	results := make([]FlatResult,
		0,
		len(response.MovieResults)+len(response.PersonResults)+
			len(response.TVResults)+len(response.TVEpisodeResults)+
			len(response.TVSeasonResults))

	for _, result := range response.MovieResults {
		results = append(results, FlatResult{IMDBID: id, Type: "movie", Data: result})
	}
	for _, result := range response.PersonResults {
		results = append(results, FlatResult{IMDBID: id, Type: "person", Data: result})
	}
	for _, result := range response.TVResults {
		results = append(results, FlatResult{IMDBID: id, Type: "tv", Data: result})
	}
	for _, result := range response.TVEpisodeResults {
		results = append(results, FlatResult{IMDBID: id, Type: "tv_episode", Data: result})
	}
	for _, result := range response.TVSeasonResults {
		results = append(results, FlatResult{IMDBID: id, Type: "tv_season", Data: result})
	}

	return results
}

func fetchCrewInfoAndRating(ctx context.Context, imdbID string) ([]map[string]interface{}, *float64, error) {
	db, err := sql.Open("sqlite3", fmt.Sprintf("file:%s?mode=ro", primaryDBPath))
	if err != nil {
		return nil, nil, fmt.Errorf("failed to open database: %w", err)
	}
	defer db.Close()

	crewQuery := `
		SELECT c.category as type, p.name, p.person_id as id
		FROM crew c
		JOIN people p ON c.person_id = p.person_id
		WHERE c.title_id = ?
	`

	ratingQuery := `
		SELECT rating
		FROM ratings
		WHERE title_id = ?
	`

	crewRows, err := db.QueryContext(ctx, crewQuery, imdbID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to execute crew query: %w", err)
	}
	defer crewRows.Close()

	if crewRows.Err() != nil {
		return nil, nil, fmt.Errorf("failed to execute crew query: %w", crewRows.Err())
	}

	var crew []map[string]interface{}
	for crewRows.Next() {
		var crewMember struct {
			Type string
			Name string
			ID   string
		}
		if err := crewRows.Scan(&crewMember.Type, &crewMember.Name, &crewMember.ID); err != nil {
			return nil, nil, fmt.Errorf("failed to scan crew row: %w", err)
		}
		crew = append(crew, map[string]interface{}{
			"type": crewMember.Type,
			"name": crewMember.Name,
			"id":   crewMember.ID,
		})
	}

	var imdbRating *float64
	err = db.QueryRowContext(ctx, ratingQuery, imdbID).Scan(&imdbRating)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			return nil, nil, fmt.Errorf("failed to fetch IMDB rating: %w", err)
		}
	}

	return crew, imdbRating, nil
}

func cacheResults(ctx context.Context, db *sql.DB, lang string, results []FlatResult) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		err := tx.Rollback()
		if err != nil {
			logger.Error("Failed to rollback transaction", "error", err)
		}
	}()

	stmt, err := tx.PrepareContext(ctx, "INSERT OR REPLACE INTO tmdb_cache (imdb_id, type, lang, data, created_at) VALUES (?, ?, ?, ?, ?)")
	if err != nil {
		return fmt.Errorf("failed to prepare statement: %w", err)
	}
	defer stmt.Close()

	now := time.Now().UTC()

	for _, result := range results {
		if _, err := stmt.ExecContext(ctx, result.IMDBID, result.Type, lang, result.Data, now); err != nil {
			return fmt.Errorf("failed to insert result: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

```

Also exampe of grid renerer that I really liked. It uses shadcn components:

```
import React from 'react';
import * as reactTable from '@tanstack/react-table';

import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export type SearchResultItem = {
  adult: boolean;
  backdrop_path: string;
  genre_ids: number[];
  id: number;
  imdb_id: string;
  imdb_rating: number | null;
  media_type: 'movie' | 'tv';
  original_language: string;
  overview: string;
  popularity: number;
  poster_path: string;
  vote_average: number;
  vote_count: number;
  type: 'movie' | 'tv' | 'tv_season' | 'tv_episode';
  crew: {
    id: string;
    type:
      | 'actress'
      | 'archive_footage'
      | 'archive_sound'
      | 'casting_director'
      | 'cinematographer'
      | 'composer'
      | 'director'
      | 'editor'
      | 'producer'
      | 'production_designer'
      | 'self'
      | 'writer';
    name: string;
  }[];
} & (
  | {
      type: 'movie';
      original_title: string;
      release_date: string;
      title: string;
      video: boolean;
    }
  | {
      type: 'tv' | 'tv_season' | 'tv_episode';
      first_air_date: string;
      name: string;
      original_name: string;
      origin_country: string[];
    }
);

type SearchResultsProps = {
  results: SearchResultItem[];
};

function kpUrl(val: string) {
  return `https://www.kinopoisk.ru/index.php?kp_query=${encodeURIComponent(val)}`;
}

export const SearchResults: React.FC<SearchResultsProps> = ({ results }) => {
  const table = reactTable.useReactTable({
    data: results,
    columns: [
      {
        accessorFn: (row) => (row.type === 'movie' ? row.title : row.name),
        id: 'title',
      },
    ],
    getCoreRowModel: reactTable.getCoreRowModel(),
    getSortedRowModel: reactTable.getSortedRowModel(),
    getFilteredRowModel: reactTable.getFilteredRowModel(),
  });

  const getDirectors = (item: SearchResultItem) => {
    let dir = item.crew
      .filter((member) => member.type === 'director')
      .map((director) => director.name);

    if (dir.length === 0) {
      dir = item.crew
        .filter((member) => member.type === 'writer')
        .map((director) => director.name);
    }

    if (dir.length === 0) {
      dir = item.crew
        .filter((member) => member.type === 'producer')
        .map((director) => director.name);
    }

    return dir;
  };

  return (
    <div className="w-full space-y-6 mt-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 px-6">
        {table.getRowModel().rows.map((row) => {
          const item = row.original;
          const directors = getDirectors(item);
          const rating = item.imdb_rating ?? item.vote_average;
          return (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <CardHeader className="p-0">
                <div className="aspect-[2/3] relative">
                  {item.poster_path ? (
                    <img
                      src={`/api/image${item.poster_path}`}
                      alt={`Poster for ${item.type === 'movie' ? item.title : item.name}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-500">
                      No poster available
                    </div>
                  )}
                  <div className="absolute top-2 right-2">
                    <Badge
                      variant="secondary"
                      className={`opacity-90 ${rating >= 6.5 ? 'bg-green-700 hover:bg-green-800' : ''}`}
                    >
                      {rating.toFixed(1)}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4 flex-grow flex flex-col">
                <a
                  href={kpUrl(item.type === 'movie' ? item.title : item.name)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <h3 className="text-lg font-semibold line-clamp-2 mb-1">
                    {item.type === 'movie' ? item.title : item.name}
                  </h3>
                </a>
                <div className="text-sm text-gray-500 flex items-center justify-center gap-2 mt-auto">
                  <div className="mb-auto">
                    {new Date(
                      (item.type === 'movie'
                        ? item.release_date
                        : item.first_air_date) as string,
                    ).getFullYear()}
                  </div>
                  {directors.length > 0 && (
                    <div className="ml-auto flex flex-col text-right">
                      {directors.map((director) => (
                        <a
                          key={director}
                          href={kpUrl(director)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {director}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
              <Separator />
              <CardFooter className="p-4">
                <p className="text-sm line-clamp-3">
                  {item.overview || 'No overview available'}
                </p>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
```

Db schema are located at @src/db/schema.ts, they are drizzle schemas.

Use this skills:
1. frontend design skills
2. shadcn skills

Use this core libs:
1. Tastask table
2. shadcn components
3. frizzle for sqlite
4. use react server components to render table, for example. Or to just get data


---

What I want to change:
1. Use shadcn slider
2. Improve filterer look - make it more vertical
3. Remove weird glowing effect
4. Create index if not exists:

CREATE INDEX idx_ratings_rating_votes ON ratings (rating DESC, votes, title_id);
CREATE INDEX idx_titles_type_premiered ON titles (type, premiered, title_id);

CREATE VIRTUAL TABLE people_fts USING fts5(
    person_id UNINDEXED, -- We store it to join, but don't need to search substrings of IDs
    name,
    content='people',
    tokenize='trigram'
);

-- Backfill the index with existing data
INSERT INTO people_fts(person_id, name) 
SELECT person_id, name FROM people;

CREATE TRIGGER people_ai AFTER INSERT ON people BEGIN
  INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
END;


CREATE TRIGGER people_ad AFTER DELETE ON people BEGIN
  INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
END;

CREATE TRIGGER people_au AFTER UPDATE ON people BEGIN
  INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
  INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
END;

5. Director search doesn't work
6. Proxy doesn't work
7. Make public list toggle separate from saving form
8. stream posters
9. why tmdb even cache fetching is slow?

---

When download imdb - I need also run this. Otherwise you will not be able to make hot replace:

CREATE INDEX idx_ratings_rating_votes ON ratings (rating DESC, votes, title_id);
CREATE INDEX idx_titles_type_premiered ON titles (type, premiered, title_id);

CREATE VIRTUAL TABLE people_fts USING fts5(
    person_id UNINDEXED, -- We store it to join, but don't need to search substrings of IDs
    name,
    content='people',
    tokenize='trigram'
);

-- Backfill the index with existing data
INSERT INTO people_fts(person_id, name) 
SELECT person_id, name FROM people;

CREATE TRIGGER people_ai AFTER INSERT ON people BEGIN
  INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
END;


CREATE TRIGGER people_ad AFTER DELETE ON people BEGIN
  INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
END;

CREATE TRIGGER people_au AFTER UPDATE ON people BEGIN
  INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
  INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
END;

also use uuid everywhere
