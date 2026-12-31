CREATE TABLE `treatment_schedule` (
	`treatment_id` text NOT NULL,
	`valid_from` text NOT NULL,
	`dose` real NOT NULL,
	`times` text NOT NULL,
	`every_days` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`treatment_id`, `valid_from`),
	FOREIGN KEY (`treatment_id`) REFERENCES `treatment`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "schedule_every_days_positive" CHECK("treatment_schedule"."every_days" > 0)
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_treatment` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`medication_id` text NOT NULL,
	`starts_on` integer DEFAULT true NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`notes` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`medication_id`) REFERENCES `medication`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "treatment_dates_in_order" CHECK("__new_treatment"."end_date" is null or "__new_treatment"."end_date" >= "__new_treatment"."start_date")
);
--> statement-breakpoint
INSERT INTO `__new_treatment`("id", "pet_id", "medication_id", "starts_on", "start_date", "end_date", "notes") SELECT "id", "pet_id", "medication_id", "starts_on", "start_date", "end_date", "notes" FROM `treatment`;--> statement-breakpoint
DROP TABLE `treatment`;--> statement-breakpoint
ALTER TABLE `__new_treatment` RENAME TO `treatment`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `dose_log` ADD `dose` real;