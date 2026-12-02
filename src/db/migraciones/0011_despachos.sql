CREATE TABLE `despacho` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`cantidad` integer NOT NULL,
	`documento` text,
	`nota` text,
	`fecha` integer NOT NULL,
	`registrado_por` text NOT NULL,
	`anulado_en` integer,
	`anulado_por` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "despacho_cantidad_positiva" CHECK("despacho"."cantidad" > 0)
);
