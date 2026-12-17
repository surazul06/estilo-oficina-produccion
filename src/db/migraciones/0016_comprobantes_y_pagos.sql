CREATE TABLE `comprobante` (
	`id` text PRIMARY KEY NOT NULL,
	`tipo` text NOT NULL,
	`numero` text NOT NULL,
	`numero_normalizado` text NOT NULL,
	`proveedor_id` text NOT NULL,
	`monto` real NOT NULL,
	`fecha` integer NOT NULL,
	`archivo_id` text,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`subido_por` text NOT NULL,
	`controlado_por` text,
	`controlado_en` integer,
	`anulado_en` integer,
	`anulado_por` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`proveedor_id`) REFERENCES `proveedor`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`archivo_id`) REFERENCES `archivo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subido_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`controlado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "comprobante_monto_positivo" CHECK("comprobante"."monto" > 0)
);
--> statement-breakpoint
CREATE TABLE `comprobante_compra` (
	`comprobante_id` text NOT NULL,
	`compra_id` text NOT NULL,
	PRIMARY KEY(`comprobante_id`, `compra_id`),
	FOREIGN KEY (`comprobante_id`) REFERENCES `comprobante`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`compra_id`) REFERENCES `compra`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pago` (
	`id` text PRIMARY KEY NOT NULL,
	`compra_id` text NOT NULL,
	`monto` real NOT NULL,
	`fecha` integer NOT NULL,
	`medio` text NOT NULL,
	`nota` text,
	`registrado_por` text NOT NULL,
	`anulado_en` integer,
	`anulado_por` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`compra_id`) REFERENCES `compra`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pago_monto_positivo" CHECK("pago"."monto" > 0)
);
