CREATE TABLE `condition` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`name` text NOT NULL,
	`diagnosed_on` text,
	`status` text DEFAULT 'active' NOT NULL,
	`notes` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `day` (
	`pet_id` text NOT NULL,
	`date` text NOT NULL,
	`pee_count` integer,
	`poop_count` integer,
	`weight_grams` integer,
	`notes` text,
	`confirmed_at` integer,
	`import_batch_id` text,
	PRIMARY KEY(`pet_id`, `date`),
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "day_pee_not_negative" CHECK("day"."pee_count" >= 0),
	CONSTRAINT "day_poop_not_negative" CHECK("day"."poop_count" >= 0),
	CONSTRAINT "day_weight_positive" CHECK("day"."weight_grams" > 0)
);
--> statement-breakpoint
CREATE TABLE `default_meal` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`food_id` text NOT NULL,
	`grams` real NOT NULL,
	`moment` text,
	`starts_on` integer DEFAULT true NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `default_note` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`text` text NOT NULL,
	`starts_on` integer DEFAULT true NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `dose_log` (
	`id` text PRIMARY KEY NOT NULL,
	`treatment_id` text NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`status` text NOT NULL,
	`given_at` integer,
	FOREIGN KEY (`treatment_id`) REFERENCES `treatment`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dose_once_per_slot` ON `dose_log` (`treatment_id`,`date`,`slot`);--> statement-breakpoint
CREATE TABLE `episode` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`date` text NOT NULL,
	`time` text,
	`type` text NOT NULL,
	`severity` text,
	`notes` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `episode_pet_date` ON `episode` (`pet_id`,`date`);--> statement-breakpoint
CREATE TABLE `food` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`kind` text DEFAULT 'wet' NOT NULL,
	`kcal_per_100g` real,
	`archived` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `import_batch` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`file_name` text NOT NULL,
	`row_count` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`reverted_at` integer,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `meal` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`date` text NOT NULL,
	`food_id` text NOT NULL,
	`grams_offered` real,
	`grams_eaten` real,
	`moment` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `meal_pet_date` ON `meal` (`pet_id`,`date`);--> statement-breakpoint
CREATE TABLE `medication` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'medicine' NOT NULL,
	`unit` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pet` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`birth_date` text,
	`birth_date_estimated` integer DEFAULT false NOT NULL,
	`breed` text,
	`sex` text,
	`neutered` integer,
	`photo` text,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `treatment` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`medication_id` text NOT NULL,
	`dose` real NOT NULL,
	`times` text NOT NULL,
	`every_days` integer DEFAULT 1 NOT NULL,
	`starts_on` integer DEFAULT true NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`notes` text,
	FOREIGN KEY (`pet_id`) REFERENCES `pet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`medication_id`) REFERENCES `medication`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "treatment_every_days_positive" CHECK("treatment"."every_days" > 0),
	CONSTRAINT "treatment_dates_in_order" CHECK("treatment"."end_date" is null or "treatment"."end_date" >= "treatment"."start_date")
);
