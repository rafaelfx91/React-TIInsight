CREATE TABLE `app_settings` (
	`id` int NOT NULL,
	`username` varchar(64) NOT NULL DEFAULT 'admin',
	`passwordHash` varchar(255) NOT NULL,
	`passwordSalt` varchar(64) NOT NULL,
	`sessionSecret` varchar(128) NOT NULL,
	`passwordVersion` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `exclusions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('name','phone') NOT NULL,
	`value` varchar(255) NOT NULL,
	`label` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `exclusions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `imports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`fileName` varchar(255) NOT NULL,
	`rowCount` int NOT NULL DEFAULT 0,
	`skippedCount` int NOT NULL DEFAULT 0,
	`source` varchar(16) NOT NULL DEFAULT 'upload',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `imports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tickets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`importId` int,
	`protocolo` varchar(64),
	`nome` varchar(255) NOT NULL,
	`nomeNorm` varchar(255) NOT NULL,
	`numero` varchar(64),
	`numeroNorm` varchar(32) NOT NULL DEFAULT '',
	`atendente` varchar(128),
	`tags` varchar(255),
	`departamento` varchar(128),
	`conexao` varchar(128),
	`inicio` datetime,
	`encerramento` datetime,
	`assunto` varchar(255),
	`resumo` text,
	`tempoTotal` int,
	`primeiroEspera` int,
	`esperaMedia` int,
	`tipo` varchar(16),
	`transferencias` varchar(64),
	`deptMaiorEspera` varchar(128),
	`maiorEspera` int,
	`inicioMaiorEspera` datetime,
	`fimMaiorEspera` datetime,
	`clientKey` varchar(96) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `tickets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
CREATE INDEX `tickets_inicio_idx` ON `tickets` (`inicio`);--> statement-breakpoint
CREATE INDEX `tickets_client_idx` ON `tickets` (`clientKey`);--> statement-breakpoint
CREATE INDEX `tickets_import_idx` ON `tickets` (`importId`);