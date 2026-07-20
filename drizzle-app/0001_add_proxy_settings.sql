CREATE TABLE `proxy_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`proxy_url` text,
	`updated_at` integer NOT NULL
);
