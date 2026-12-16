CREATE TABLE `compra` (
	`id` text PRIMARY KEY NOT NULL,
	`linea_id` text NOT NULL,
	`proveedor_id` text NOT NULL,
	`cantidad` real NOT NULL,
	`precio_unitario` real NOT NULL,
	`incluye_igv` integer NOT NULL,
	`fecha` integer NOT NULL,
	`registrado_por` text NOT NULL,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`linea_id`) REFERENCES `linea_pedido`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`proveedor_id`) REFERENCES `proveedor`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "compra_cantidad_positiva" CHECK("compra"."cantidad" > 0),
	CONSTRAINT "compra_precio_no_negativo" CHECK("compra"."precio_unitario" >= 0)
);
--> statement-breakpoint
CREATE TABLE `linea_pedido` (
	`id` text PRIMARY KEY NOT NULL,
	`pedido_id` text NOT NULL,
	`material_id` text NOT NULL,
	`color` text,
	`cantidad` real NOT NULL,
	`nota` text,
	FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "linea_pedido_cantidad_positiva" CHECK("linea_pedido"."cantidad" > 0)
);
--> statement-breakpoint
CREATE TABLE `pedido` (
	`id` text PRIMARY KEY NOT NULL,
	`solicitado_por` text NOT NULL,
	`rol_solicitante` text NOT NULL,
	`proyecto_id` text,
	`item_id` text,
	`nota` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`solicitado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`proyecto_id`) REFERENCES `proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `proveedor` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`nombre_normalizado` text NOT NULL,
	`contacto` text,
	`telefono` text,
	`enlace` text,
	`nota` text,
	`creado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proveedor_nombre_unico` ON `proveedor` (`nombre_normalizado`);--> statement-breakpoint
CREATE TABLE `recepcion` (
	`id` text PRIMARY KEY NOT NULL,
	`compra_id` text NOT NULL,
	`cantidad` real NOT NULL,
	`fecha` integer NOT NULL,
	`registrado_por` text NOT NULL,
	`anulada_en` integer,
	`anulada_por` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`compra_id`) REFERENCES `compra`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`anulada_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "recepcion_cantidad_positiva" CHECK("recepcion"."cantidad" > 0)
);
--> statement-breakpoint
ALTER TABLE `material` ADD `ubicacion` text;