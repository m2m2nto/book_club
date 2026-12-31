CREATE TABLE `suggestions` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL,
  `status` text DEFAULT 'draft' NOT NULL,
  `brief` text,
  `decline_reason` text,
  `issue_number` integer,
  `decided_by_user_id` integer,
  `sent_at` text,
  `decided_at` text,
  `live_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`),
  FOREIGN KEY (`decided_by_user_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE INDEX `suggestions_user_idx` ON `suggestions` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `suggestions_issue_unique` ON `suggestions` (`issue_number`);
--> statement-breakpoint
CREATE TABLE `suggestion_messages` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `suggestion_id` integer NOT NULL,
  `author` text NOT NULL,
  `text` text NOT NULL,
  `created_at` text NOT NULL,
  FOREIGN KEY (`suggestion_id`) REFERENCES `suggestions`(`id`)
);
--> statement-breakpoint
CREATE INDEX `suggestion_messages_suggestion_idx` ON `suggestion_messages` (`suggestion_id`);
