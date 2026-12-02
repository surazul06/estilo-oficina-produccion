ALTER TABLE `avance_item` ADD `terminadas` integer DEFAULT 0 NOT NULL CHECK (`terminadas` >= 0);--> statement-breakpoint
UPDATE `avance_item` SET `terminadas` = (SELECT `cantidad` FROM `item_proyecto` WHERE `item_proyecto`.`id` = `avance_item`.`item_id`) WHERE `estado` = 'terminado';
