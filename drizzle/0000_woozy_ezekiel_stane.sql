CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`doctor_id` text NOT NULL,
	`day` text NOT NULL,
	`token` integer NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`reason` text NOT NULL,
	`created` integer NOT NULL,
	`started` integer,
	`finished` integer,
	`diagnosis` text,
	`prescription` text,
	`advice` text,
	FOREIGN KEY (`patient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_token` ON `bookings` (`doctor_id`,`day`,`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `one_live_patient` ON `bookings` (`patient_id`,`day`) WHERE status in ('waiting','active');--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_doctor` ON `bookings` (`doctor_id`,`day`) WHERE status='active';--> statement-breakpoint
CREATE TABLE `doctors` (
	`id` text PRIMARY KEY NOT NULL,
	`specialty` text NOT NULL,
	`hospital` text NOT NULL,
	`minutes` integer DEFAULT 10 NOT NULL,
	`available` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`hash` text NOT NULL,
	`salt` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);