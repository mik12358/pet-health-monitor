CREATE TABLE `default_episode` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`type` text NOT NULL,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `day` ADD `touched_at` integer;