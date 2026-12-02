CREATE TABLE `avance_estacion` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`area` text NOT NULL,
	`estacion` text NOT NULL,
	`terminadas` integer DEFAULT 0 NOT NULL,
	`actualizado_por` text,
	`actualizado_en` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item_proyecto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actualizado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "avance_estacion_no_negativas" CHECK("avance_estacion"."terminadas" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `avance_estacion_unica` ON `avance_estacion` (`item_id`,`area`,`estacion`);--> statement-breakpoint
-- Lo que ya estaba anotado por área (unidades terminadas del área completa) pasa a todas las estaciones de esa área.
INSERT INTO `avance_estacion` (`id`, `item_id`, `area`, `estacion`, `terminadas`, `actualizado_por`, `actualizado_en`)
SELECT lower(hex(randomblob(16))), a.`item_id`, a.`area`, e.`estacion`, a.`terminadas`, a.`actualizado_por`, a.`actualizado_en`
FROM `avance_item` a
JOIN (
  SELECT 'melamina' AS area, 'corte' AS estacion UNION ALL SELECT 'melamina', 'canteado' UNION ALL SELECT 'melamina', 'taladrado' UNION ALL SELECT 'melamina', 'armado'
  UNION ALL SELECT 'metal', 'corte' UNION ALL SELECT 'metal', 'soldadura' UNION ALL SELECT 'metal', 'pintura' UNION ALL SELECT 'metal', 'armado'
  UNION ALL SELECT 'tercero', 'recibido'
) e ON e.area = a.area
WHERE a.`terminadas` > 0;
