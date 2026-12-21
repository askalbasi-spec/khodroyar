CREATE TABLE `family_garages` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`ownerId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `family_garages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `family_invites` (
	`id` varchar(36) NOT NULL,
	`garageId` varchar(36) NOT NULL,
	`codeHash` varchar(64) NOT NULL,
	`role` enum('editor','viewer') NOT NULL,
	`createdBy` int NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`acceptedBy` int,
	`acceptedAt` timestamp,
	`revokedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `family_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `family_invites_codeHash_unique` UNIQUE(`codeHash`)
);
--> statement-breakpoint
CREATE TABLE `family_members` (
	`id` varchar(36) NOT NULL,
	`garageId` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`role` enum('owner','editor','viewer') NOT NULL,
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `family_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `family_members_user_unique` UNIQUE(`userId`),
	CONSTRAINT `family_members_garage_user_unique` UNIQUE(`garageId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `family_snapshots` (
	`garageId` varchar(36) NOT NULL,
	`revision` int NOT NULL DEFAULT 1,
	`data` json NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `family_snapshots_garageId` PRIMARY KEY(`garageId`)
);
--> statement-breakpoint
ALTER TABLE `family_garages` ADD CONSTRAINT `family_garages_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_invites` ADD CONSTRAINT `family_invites_garageId_family_garages_id_fk` FOREIGN KEY (`garageId`) REFERENCES `family_garages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_invites` ADD CONSTRAINT `family_invites_createdBy_users_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_invites` ADD CONSTRAINT `family_invites_acceptedBy_users_id_fk` FOREIGN KEY (`acceptedBy`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_members` ADD CONSTRAINT `family_members_garageId_family_garages_id_fk` FOREIGN KEY (`garageId`) REFERENCES `family_garages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_members` ADD CONSTRAINT `family_members_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `family_snapshots` ADD CONSTRAINT `family_snapshots_garageId_family_garages_id_fk` FOREIGN KEY (`garageId`) REFERENCES `family_garages`(`id`) ON DELETE cascade ON UPDATE no action;