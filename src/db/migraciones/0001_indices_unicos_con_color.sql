-- SQLite trata dos NULL como distintos en un índice único. Para que "sin color" (NULL)
-- también sea único, se indexa coalesce(color, '').
CREATE UNIQUE INDEX `stock_material_color` ON `stock` (`material_id`, coalesce(`color`, ''));--> statement-breakpoint
CREATE UNIQUE INDEX `optimizado_proyecto_material_color` ON `optimizado` (`proyecto_id`, `material_id`, coalesce(`color`, ''));
