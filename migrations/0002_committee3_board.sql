ALTER TABLE `assessments` ADD `l1_level_id` integer;--> statement-breakpoint
ALTER TABLE `assessments` ADD `l1_level_name` text;--> statement-breakpoint
ALTER TABLE `assessments` ADD `l1_level_summary` text;--> statement-breakpoint
ALTER TABLE `assessments` ADD `board_level_id` integer;--> statement-breakpoint
ALTER TABLE `assessments` ADD `board_level_name` text;--> statement-breakpoint
ALTER TABLE `assessments` ADD `board_note` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `assessments` ADD `board_by` text;--> statement-breakpoint
ALTER TABLE `assessments` ADD `board_at` integer;