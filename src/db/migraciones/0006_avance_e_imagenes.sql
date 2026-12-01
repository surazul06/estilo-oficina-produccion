CREATE TABLE `avance_item` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`area` text NOT NULL,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`horas_estimadas` real,
	`actualizado_por` text,
	`actualizado_en` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actualizado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "avance_horas_no_negativas" CHECK("avance_item"."horas_estimadas" IS NULL OR "avance_item"."horas_estimadas" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `avance_item_area` ON `avance_item` (`item_id`,`area`);--> statement-breakpoint
ALTER TABLE `material` ADD `imagen_archivo_id` text REFERENCES archivo(id);--> statement-breakpoint
ALTER TABLE `modelo` ADD `imagen_archivo_id` text REFERENCES archivo(id);