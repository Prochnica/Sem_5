ALTER TABLE `products` ADD `image_file` text;--> statement-breakpoint
ALTER TABLE `products` ADD `image_prompt` text;--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'enamel whistling kettle' WHERE `slug` = 'czajnik-emaliowany';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'oak cutting board' WHERE `slug` = 'deska-debowa';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'over-ear headphones' WHERE `slug` = 'sluchawki-nauszne';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'adjustable desk lamp' WHERE `slug` = 'lampka-biurkowa';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'wool throw blanket' WHERE `slug` = 'koc-welniany';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'narrow ceramic vase' WHERE `slug` = 'wazon-ceramiczny';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'steel jump rope' WHERE `slug` = 'skakanka-stalowa';--> statement-breakpoint
UPDATE `products` SET `image_prompt` = 'exercise mat' WHERE `slug` = 'mata-treningowa';