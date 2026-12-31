CREATE TABLE `orders` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `title` text NOT NULL,
  `closes_at` text NOT NULL,
  `created_by_user_id` integer NOT NULL,
  `coordinator_user_id` integer NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`),
  FOREIGN KEY (`coordinator_user_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_books` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `order_id` integer NOT NULL,
  `title` text NOT NULL,
  `author` text NOT NULL,
  `cover_url` text,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
);
--> statement-breakpoint
CREATE INDEX `order_books_order_idx` ON `order_books` (`order_id`);
--> statement-breakpoint
CREATE TABLE `order_choices` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `order_id` integer NOT NULL,
  `order_book_id` integer NOT NULL,
  `user_id` integer NOT NULL,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
  FOREIGN KEY (`order_book_id`) REFERENCES `order_books`(`id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `order_choice_unique` ON `order_choices` (`order_id`, `order_book_id`, `user_id`);
--> statement-breakpoint
CREATE TABLE `order_answers` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `order_id` integer NOT NULL,
  `user_id` integer NOT NULL,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `order_answer_unique` ON `order_answers` (`order_id`, `user_id`);
