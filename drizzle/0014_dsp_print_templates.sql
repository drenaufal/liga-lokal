CREATE TABLE `dsp_print_templates` (
	`id` char(36) NOT NULL,
	`club_id` char(36) NOT NULL,
	`competition_id` char(36) NOT NULL,
	`builtin_layout` json,
	`custom_layout` json,
	`image_id` char(36),
	`image_data` longtext,
	`mime_type` varchar(32),
	`width` int,
	`height` int,
	`updated_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `dsp_print_templates_id` PRIMARY KEY(`id`),
	CONSTRAINT `dsp_print_club_competition_idx` UNIQUE(`club_id`,`competition_id`)
);
--> statement-breakpoint
ALTER TABLE `dsp_print_templates` ADD CONSTRAINT `dsp_print_templates_club_id_clubs_id_fk` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dsp_print_templates` ADD CONSTRAINT `dsp_print_templates_competition_id_competitions_id_fk` FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dsp_print_templates` ADD CONSTRAINT `dsp_print_templates_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;