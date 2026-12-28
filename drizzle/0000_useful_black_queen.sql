CREATE TABLE `games` (
	`id` text PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`version` integer NOT NULL,
	`deadline` integer,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `games_updated` ON `games` (`updated`);--> statement-breakpoint
CREATE TABLE `limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`until` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `limits_until` ON `limits` (`until`);