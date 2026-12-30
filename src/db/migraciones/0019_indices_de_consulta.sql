CREATE INDEX `accesorio_modelo_version` ON `accesorio_modelo` (`version_modelo_id`);--> statement-breakpoint
CREATE INDEX `cambio_estado_item_item` ON `cambio_estado_item` (`item_id`);--> statement-breakpoint
CREATE INDEX `compra_linea` ON `compra` (`linea_id`);--> statement-breakpoint
CREATE INDEX `compra_proveedor` ON `compra` (`proveedor_id`);--> statement-breakpoint
CREATE INDEX `comprobante_compra_compra` ON `comprobante_compra` (`compra_id`);--> statement-breakpoint
CREATE INDEX `cotizacion_linea` ON `cotizacion` (`linea_id`);--> statement-breakpoint
CREATE INDEX `despacho_item` ON `despacho` (`item_id`);--> statement-breakpoint
CREATE INDEX `item_proyecto_proyecto` ON `item_proyecto` (`proyecto_id`);--> statement-breakpoint
CREATE INDEX `linea_pedido_pedido` ON `linea_pedido` (`pedido_id`);--> statement-breakpoint
CREATE INDEX `linea_pedido_material` ON `linea_pedido` (`material_id`);--> statement-breakpoint
CREATE INDEX `pago_compra` ON `pago` (`compra_id`);--> statement-breakpoint
CREATE INDEX `pedido_proyecto` ON `pedido` (`proyecto_id`);--> statement-breakpoint
CREATE INDEX `pieza_version` ON `pieza` (`version_modelo_id`);--> statement-breakpoint
CREATE INDEX `recepcion_compra` ON `recepcion` (`compra_id`);--> statement-breakpoint
CREATE INDEX `revision_item` ON `revision` (`item_id`);