ALTER TABLE `book_surveys` ADD COLUMN `winner_count` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `book_survey_options` ADD COLUMN `chosen` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE `book_survey_options` SET `chosen` = 1 WHERE EXISTS (
  SELECT 1 FROM `book_surveys`
  WHERE `book_surveys`.`id` = `book_survey_options`.`survey_id`
    AND `book_surveys`.`status` = 'closed'
    AND `book_surveys`.`resolved_book_id` = `book_survey_options`.`book_id`
);
--> statement-breakpoint
CREATE TABLE `meeting_books` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `meeting_id` integer NOT NULL,
  `book_id` integer NOT NULL,
  FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`),
  FOREIGN KEY (`book_id`) REFERENCES `books`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meeting_books_book_unique` ON `meeting_books` (`book_id`);
--> statement-breakpoint
CREATE INDEX `meeting_books_meeting_idx` ON `meeting_books` (`meeting_id`);
--> statement-breakpoint
INSERT INTO `meeting_books` (`meeting_id`, `book_id`)
SELECT `id`, `book_id` FROM `meetings`
WHERE `book_id` IS NOT NULL AND `status` != 'cancelled';
