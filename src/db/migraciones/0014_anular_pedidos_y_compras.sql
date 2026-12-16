ALTER TABLE `compra` ADD `anulada_en` integer;--> statement-breakpoint
ALTER TABLE `compra` ADD `anulada_por` text REFERENCES usuario(id);--> statement-breakpoint
ALTER TABLE `linea_pedido` ADD `anulado_en` integer;--> statement-breakpoint
ALTER TABLE `linea_pedido` ADD `anulado_por` text REFERENCES usuario(id);--> statement-breakpoint
ALTER TABLE `pedido` ADD `anulado_en` integer;--> statement-breakpoint
ALTER TABLE `pedido` ADD `anulado_por` text REFERENCES usuario(id);