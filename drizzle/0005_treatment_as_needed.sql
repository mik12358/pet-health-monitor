ALTER TABLE `treatment` ADD `as_needed` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Until now a treatment without an end that started off was given only when needed.
UPDATE `treatment` SET `as_needed` = true WHERE `starts_on` = false AND `end_date` IS NULL;
