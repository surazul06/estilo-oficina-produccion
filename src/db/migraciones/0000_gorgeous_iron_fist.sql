CREATE TABLE `accesorio_modelo` (
	`id` text PRIMARY KEY NOT NULL,
	`version_modelo_id` text NOT NULL,
	`material_id` text NOT NULL,
	`cantidad_por_unidad` real NOT NULL,
	`area` text NOT NULL,
	`clave_color` text,
	FOREIGN KEY (`version_modelo_id`) REFERENCES `version_modelo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `archivo` (
	`id` text PRIMARY KEY NOT NULL,
	`tipo` text NOT NULL,
	`clave` text NOT NULL,
	`nombre_original` text NOT NULL,
	`tamano_bytes` integer NOT NULL,
	`subido_por` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`subido_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cambio_estado_item` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`desde` text NOT NULL,
	`hacia` text NOT NULL,
	`usuario_id` text NOT NULL,
	`motivo` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `checklist_norma` (
	`id` text PRIMARY KEY NOT NULL,
	`norma` text NOT NULL,
	`version` integer NOT NULL,
	`vigente` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checklist_norma_version` ON `checklist_norma` (`norma`,`version`);--> statement-breakpoint
CREATE TABLE `item_proyecto` (
	`id` text PRIMARY KEY NOT NULL,
	`proyecto_id` text NOT NULL,
	`descripcion` text NOT NULL,
	`cantidad` integer NOT NULL,
	`version_modelo_id` text,
	`version_congelada_id` text,
	`estado` text DEFAULT 'por_revisar' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`colores` text DEFAULT '{}' NOT NULL,
	`archivo_fuente_id` text,
	`pagina_fuente` integer,
	FOREIGN KEY (`proyecto_id`) REFERENCES `proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`version_modelo_id`) REFERENCES `version_modelo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`version_congelada_id`) REFERENCES `version_modelo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`archivo_fuente_id`) REFERENCES `archivo`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "item_cantidad_positiva" CHECK("item_proyecto"."cantidad" > 0)
);
--> statement-breakpoint
CREATE TABLE `material` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`espesor_mm` integer,
	`unidad_compra` text NOT NULL,
	`unidad_consumo` text NOT NULL,
	`factor_conversion` real NOT NULL,
	`merma` real DEFAULT 0 NOT NULL,
	`plancha_largo_mm` integer,
	`plancha_ancho_mm` integer,
	CONSTRAINT "material_factor_positivo" CHECK("material"."factor_conversion" > 0),
	CONSTRAINT "material_merma_rango" CHECK("material"."merma" >= 0 AND "material"."merma" <= 1)
);
--> statement-breakpoint
CREATE TABLE `modelo` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`nombre` text NOT NULL,
	`nivel` text,
	`categoria` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `modelo_codigo_unique` ON `modelo` (`codigo`);--> statement-breakpoint
CREATE TABLE `optimizado` (
	`id` text PRIMARY KEY NOT NULL,
	`proyecto_id` text NOT NULL,
	`material_id` text NOT NULL,
	`color` text,
	`cantidad` real NOT NULL,
	`archivo_id` text,
	`registrado_por` text NOT NULL,
	`registrado_en` integer NOT NULL,
	FOREIGN KEY (`proyecto_id`) REFERENCES `proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`archivo_id`) REFERENCES `archivo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pieza` (
	`id` text PRIMARY KEY NOT NULL,
	`version_modelo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`area` text NOT NULL,
	`material_id` text,
	`consumo_por_unidad` real NOT NULL,
	`clave_color` text,
	`largo_mm` integer,
	`ancho_mm` integer,
	`espesor_mm` integer,
	`respetar_veta` integer DEFAULT false NOT NULL,
	`canto_l1` text,
	`canto_l2` text,
	`canto_a1` text,
	`canto_a2` text,
	`ranuras` text,
	`notas` text,
	FOREIGN KEY (`version_modelo_id`) REFERENCES `version_modelo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `proyecto` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`cliente` text NOT NULL,
	`codigo_op` text,
	`fecha_inicio` integer,
	`fecha_despacho` integer,
	`norma_aplicable` text NOT NULL,
	`estado` text DEFAULT 'activo' NOT NULL,
	`creado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `punto_checklist` (
	`id` text PRIMARY KEY NOT NULL,
	`checklist_id` text NOT NULL,
	`clave` text NOT NULL,
	`texto` text NOT NULL,
	`orden` integer NOT NULL,
	FOREIGN KEY (`checklist_id`) REFERENCES `checklist_norma`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `punto_checklist_clave` ON `punto_checklist` (`checklist_id`,`clave`);--> statement-breakpoint
CREATE TABLE `revision` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`numero_revision` integer NOT NULL,
	`usuario_id` text NOT NULL,
	`resultado` text NOT NULL,
	`observaciones` text DEFAULT '' NOT NULL,
	`puntos_marcados` text DEFAULT '[]' NOT NULL,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `stock` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text NOT NULL,
	`color` text,
	`cantidad` real NOT NULL,
	`actualizado_en` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `material`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`correo` text NOT NULL,
	`correo_verificado` integer DEFAULT false NOT NULL,
	`rol` text NOT NULL,
	`creado_en` integer NOT NULL,
	`actualizado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_correo_unique` ON `usuario` (`correo`);--> statement-breakpoint
CREATE TABLE `version_modelo` (
	`id` text PRIMARY KEY NOT NULL,
	`modelo_id` text NOT NULL,
	`numero` integer NOT NULL,
	`estado` text DEFAULT 'borrador' NOT NULL,
	`fuente` text DEFAULT 'manual' NOT NULL,
	`norma_ref` text,
	`plano_archivo_id` text,
	`validada_por` text,
	`validada_en` integer,
	`notas` text,
	FOREIGN KEY (`modelo_id`) REFERENCES `modelo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plano_archivo_id`) REFERENCES `archivo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`validada_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `version_modelo_numero` ON `version_modelo` (`modelo_id`,`numero`);