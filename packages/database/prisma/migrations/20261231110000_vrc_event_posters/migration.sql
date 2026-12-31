CREATE TABLE `VrcEventPoster` (
    `fileId` VARCHAR(191) NOT NULL,
    `guildId` VARCHAR(191) NOT NULL,
    `groupId` VARCHAR(191) NOT NULL,
    `eventId` INTEGER NOT NULL,
    `attachmentId` VARCHAR(191) NOT NULL,
    `deleteAfter` DATETIME(3) NOT NULL,
    INDEX `VrcEventPoster_guildId_groupId_deleteAfter_idx` (`guildId`, `groupId`, `deleteAfter`),
    PRIMARY KEY (`fileId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
