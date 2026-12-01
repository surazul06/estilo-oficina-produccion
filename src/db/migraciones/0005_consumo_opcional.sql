PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_pieza` (
	`id` text PRIMARY KEY NOT NULL,
	`version_modelo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`area` text NOT NULL,
	`material_id` text,
	`cantidad_por_unidad` integer DEFAULT 1 NOT NULL,
	`consumo_por_unidad` real,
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
INSERT INTO `__new_pieza`("id", "version_modelo_id", "nombre", "area", "material_id", "cantidad_por_unidad", "consumo_por_unidad", "clave_color", "largo_mm", "ancho_mm", "espesor_mm", "respetar_veta", "canto_l1", "canto_l2", "canto_a1", "canto_a2", "ranuras", "notas") SELECT "id", "version_modelo_id", "nombre", "area", "material_id", "cantidad_por_unidad", "consumo_por_unidad", "clave_color", "largo_mm", "ancho_mm", "espesor_mm", "respetar_veta", "canto_l1", "canto_l2", "canto_a1", "canto_a2", "ranuras", "notas" FROM `pieza`;--> statement-breakpoint
DROP TABLE `pieza`;--> statement-breakpoint
ALTER TABLE `__new_pieza` RENAME TO `pieza`;--> statement-breakpoint
PRAGMA foreign_keys=ON;