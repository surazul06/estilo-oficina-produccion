CREATE TABLE `movimiento_stock` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text NOT NULL,
	`color` text,
	`tipo` text NOT NULL,
	`saldo_antes` real,
	`saldo_despues` real NOT NULL,
	`usuario_id` text NOT NULL,
	`recepcion_id` text,
	`compra_id` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recepcion_id`) REFERENCES `recepcion`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`compra_id`) REFERENCES `compra`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `movimiento_stock_material` ON `movimiento_stock` (`material_id`,`creado_en`);--> statement-breakpoint
ALTER TABLE `recepcion` ADD `clave` text;--> statement-breakpoint
CREATE UNIQUE INDEX `recepcion_compra_clave` ON `recepcion` (`compra_id`,`clave`) WHERE "recepcion"."clave" is not null;--> statement-breakpoint
ALTER TABLE `stock` ADD `revision` integer DEFAULT 0 NOT NULL;