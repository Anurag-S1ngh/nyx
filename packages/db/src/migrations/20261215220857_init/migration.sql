CREATE TABLE `consents` (
	`id` text PRIMARY KEY,
	`method` text NOT NULL,
	`statement` text NOT NULL,
	`statement_version` text NOT NULL,
	`adult_attested` integer NOT NULL,
	`audio_sha256` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE TABLE `credit_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`credits` integer NOT NULL,
	`scope` text,
	`checked_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `garments` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`image_url` text NOT NULL,
	`price_cents` integer,
	`currency` text DEFAULT 'USD',
	`fabric` text,
	`fit_notes` text,
	`description` text,
	`test_status` text DEFAULT 'untested' NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `person_photos` (
	`id` text PRIMARY KEY,
	`consent_id` text NOT NULL,
	`sha256` text NOT NULL,
	`storage_path` text,
	`clothsy_image_id` text,
	`clothsy_image_expires_at` integer,
	`width` integer,
	`height` integer,
	`bytes` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`deleted_at` integer,
	CONSTRAINT `fk_person_photos_consent_id_consents_id_fk` FOREIGN KEY (`consent_id`) REFERENCES `consents`(`id`)
);
--> statement-breakpoint
CREATE TABLE `try_ons` (
	`id` text PRIMARY KEY,
	`idempotency_key` text NOT NULL,
	`person_photo_id` text NOT NULL,
	`garment_id` text NOT NULL,
	`title` text,
	`clothsy_try_on_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`error_code` text,
	`message` text,
	`result_path` text,
	`started_at` integer,
	`completed_at` integer,
	`latency_ms` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `fk_try_ons_person_photo_id_person_photos_id_fk` FOREIGN KEY (`person_photo_id`) REFERENCES `person_photos`(`id`),
	CONSTRAINT `fk_try_ons_garment_id_garments_id_fk` FOREIGN KEY (`garment_id`) REFERENCES `garments`(`id`)
);
--> statement-breakpoint
CREATE INDEX `person_photos_sha256_idx` ON `person_photos` (`sha256`);--> statement-breakpoint
CREATE UNIQUE INDEX `try_ons_idempotency_key_idx` ON `try_ons` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `try_ons_status_idx` ON `try_ons` (`status`);