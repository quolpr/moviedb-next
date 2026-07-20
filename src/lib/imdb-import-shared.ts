export const IMDB_DATASETS = [
  {
    filename: "name.basics.tsv.gz",
    table: "people",
    columns: [
      ["nconst", "person_id"],
      ["primaryName", "name"],
      ["birthYear", "born"],
      ["deathYear", "died"],
    ] as const,
  },
  {
    filename: "title.basics.tsv.gz",
    table: "titles",
    columns: [
      ["tconst", "title_id"],
      ["titleType", "type"],
      ["primaryTitle", "primary_title"],
      ["originalTitle", "original_title"],
      ["isAdult", "is_adult"],
      ["startYear", "premiered"],
      ["endYear", "ended"],
      ["runtimeMinutes", "runtime_minutes"],
      ["genres", "genres"],
    ] as const,
  },
  {
    filename: "title.akas.tsv.gz",
    table: "akas",
    columns: [
      ["titleId", "title_id"],
      ["title", "title"],
      ["region", "region"],
      ["language", "language"],
      ["types", "types"],
      ["attributes", "attributes"],
      ["isOriginalTitle", "is_original_title"],
    ] as const,
  },
  {
    filename: "title.principals.tsv.gz",
    table: "crew",
    columns: [
      ["tconst", "title_id"],
      ["ordering", "ordering"],
      ["nconst", "person_id"],
      ["category", "category"],
      ["job", "job"],
      ["characters", "characters"],
    ] as const,
  },
  {
    filename: "title.episode.tsv.gz",
    table: "episodes",
    columns: [
      ["tconst", "episode_title_id"],
      ["parentTconst", "show_title_id"],
      ["seasonNumber", "season_number"],
      ["episodeNumber", "episode_number"],
    ] as const,
  },
  {
    filename: "title.ratings.tsv.gz",
    table: "ratings",
    columns: [
      ["tconst", "title_id"],
      ["averageRating", "rating"],
      ["numVotes", "votes"],
    ] as const,
  },
] as const;

export type ImportPhase =
  | "queued"
  | "preparing"
  | "downloading"
  | "importing"
  | "indexing"
  | "analyzing"
  | "completed"
  | "failed";

export type ImportStatus = "queued" | "running" | "completed" | "failed";

export type SerializedImportJob = {
  id: string;
  status: ImportStatus;
  phase: ImportPhase;
  message: string;
  currentFile: string | null;
  currentTable: string | null;
  fileIndex: number;
  totalFiles: number;
  rowsProcessed: number;
  totalRows: number;
  downloadedBytes: number;
  totalDownloadBytes: number;
  error: string | null;
  startedByUserId: string | null;
  startedAt: string;
  finishedAt: string | null;
  updatedAt: string;
};

export type SerializedImportLog = {
  id: number;
  jobId: string;
  phase: ImportPhase;
  message: string;
  createdAt: string;
};
