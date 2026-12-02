ALTER TABLE `item_proyecto` ADD `imagen_archivo_id` text REFERENCES archivo(id);--> statement-breakpoint
ALTER TABLE `item_proyecto` ADD `ficha_archivo_id` text REFERENCES archivo(id);