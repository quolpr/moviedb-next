create table main.titles
(
    title_id        VARCHAR
        primary key,
    type            VARCHAR,
    primary_title   VARCHAR,
    original_title  VARCHAR,
    is_adult        INTEGER,
    premiered       INTEGER,
    ended           INTEGER,
    runtime_minutes INTEGER,
    genres          VARCHAR
);

create table main.akas
(
    title_id          VARCHAR
        constraint akas_titles_title_id_fk
            references main.titles,
    title             VARCHAR,
    region            VARCHAR,
    language          VARCHAR,
    types             VARCHAR,
    attributes        VARCHAR,
    is_original_title INTEGER
);

create index main.ix_akas_title
    on main.akas (title);

create index main.ix_akas_title_id
    on main.akas (title_id);

create table main.crew
(
    title_id   VARCHAR
        constraint crew_titles_title_id_fk
            references main.titles,
    person_id  VARCHAR,
    category   VARCHAR,
    job        VARCHAR,
    characters VARCHAR
);

create index main.ix_crew_category
    on main.crew (category);

create index main.ix_crew_person_id
    on main.crew (person_id);

create index main.ix_crew_title_id
    on main.crew (title_id);

create table main.episodes
(
    episode_title_id VARCHAR
        constraint episodes_titles_title_id_fk
            references main.titles,
    show_title_id    VARCHAR
        constraint episodes_titles_title_id_fk_2
            references main.titles,
    season_number    INTEGER,
    episode_number   INTEGER
);

create index main.ix_episodes_episode_title_id
    on main.episodes (episode_title_id);

create index main.ix_episodes_show_title_id
    on main.episodes (show_title_id);

create table main.people
(
    person_id VARCHAR
        primary key
        constraint people_crew_person_id_fk
            references main.crew (person_id),
    name      VARCHAR,
    born      INTEGER,
    died      INTEGER
);

create index main.ix_people_name
    on main.people (name);

create index main.ix_people_person_id
    on main.people (person_id);

create table main.ratings
(
    title_id VARCHAR
        primary key
        constraint ratings_titles_title_id_fk
            references main.titles,
    rating   INTEGER,
    votes    INTEGER
);

create index main.ix_titles_original_title
    on main.titles (original_title);

create index main.ix_titles_primary_title
    on main.titles (primary_title);

create index main.ix_titles_type
    on main.titles (type);



