CREATE TABLE `demo_bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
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
	FOREIGN KEY (`scope`) REFERENCES `demo_workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`patient_id`) REFERENCES `demo_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `demo_doctors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `demo_unique_token` ON `demo_bookings` (`scope`,`doctor_id`,`day`,`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `demo_one_live_patient` ON `demo_bookings` (`scope`,`patient_id`,`day`) WHERE status in ('waiting','active');--> statement-breakpoint
CREATE UNIQUE INDEX `demo_one_active_doctor` ON `demo_bookings` (`scope`,`doctor_id`,`day`) WHERE status='active';--> statement-breakpoint
CREATE TABLE `demo_doctors` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`specialty` text NOT NULL,
	`hospital` text NOT NULL,
	`minutes` integer DEFAULT 10 NOT NULL,
	`available` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `demo_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`scope`) REFERENCES `demo_workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `demo_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`user_id` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`scope`) REFERENCES `demo_workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `demo_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `demo_users` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`hash` text NOT NULL,
	`salt` text NOT NULL,
	`role` text NOT NULL,
	FOREIGN KEY (`scope`) REFERENCES `demo_workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `demo_email_scope` ON `demo_users` (`scope`,`email`);--> statement-breakpoint
CREATE TABLE `demo_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
