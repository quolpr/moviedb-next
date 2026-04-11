import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const titles = sqliteTable(
  "titles",
  {
    titleId: text("title_id").primaryKey(),
    type: text("type"),
    primaryTitle: text("primary_title"),
    originalTitle: text("original_title"),
    isAdult: integer("is_adult"),
    premiered: integer("premiered"),
    ended: integer("ended"),
    runtimeMinutes: integer("runtime_minutes"),
    genres: text("genres"),
  },
  (table) => [
    index("ix_titles_original_title").on(table.originalTitle),
    index("ix_titles_primary_title").on(table.primaryTitle),
    index("ix_titles_type").on(table.type),
  ]
);

export const akas = sqliteTable(
  "akas",
  {
    titleId: text("title_id").references(() => titles.titleId),
    title: text("title"),
    region: text("region"),
    language: text("language"),
    types: text("types"),
    attributes: text("attributes"),
    isOriginalTitle: integer("is_original_title"),
  },
  (table) => [
    index("ix_akas_title").on(table.title),
    index("ix_akas_title_id").on(table.titleId),
  ]
);

export const crew = sqliteTable(
  "crew",
  {
    titleId: text("title_id").references(() => titles.titleId),
    ordering: integer("ordering"),
    personId: text("person_id"),
    category: text("category"),
    job: text("job"),
    characters: text("characters"),
  },
  (table) => [
    index("ix_crew_category").on(table.category),
    index("ix_crew_person_id").on(table.personId),
    index("ix_crew_title_id").on(table.titleId),
  ]
);

export const episodes = sqliteTable(
  "episodes",
  {
    episodeTitleId: text("episode_title_id").references(() => titles.titleId),
    showTitleId: text("show_title_id").references(() => titles.titleId),
    seasonNumber: integer("season_number"),
    episodeNumber: integer("episode_number"),
  },
  (table) => [
    index("ix_episodes_episode_title_id").on(table.episodeTitleId),
    index("ix_episodes_show_title_id").on(table.showTitleId),
  ]
);

export const people = sqliteTable(
  "people",
  {
    personId: text("person_id").primaryKey(),
    name: text("name"),
    born: integer("born"),
    died: integer("died"),
  },
  (table) => [
    index("ix_people_name").on(table.name),
    index("ix_people_person_id").on(table.personId),
  ]
);

export const ratings = sqliteTable("ratings", {
  titleId: text("title_id")
    .primaryKey()
    .references(() => titles.titleId),
  rating: real("rating"),
  votes: integer("votes"),
});
