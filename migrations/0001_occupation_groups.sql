CREATE TABLE `occupation_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `occupation_groups_name_unique` ON `occupation_groups` (`name`);--> statement-breakpoint
ALTER TABLE `majors` ADD `occupation_group_id` integer REFERENCES occupation_groups(id);--> statement-breakpoint
INSERT OR IGNORE INTO `edu_levels` (`name`, `sort_order`) VALUES ('หลักสูตร ปวช.67', 1), ('หลักสูตร ปวส.67', 2);
