-- Older bot installations may already have some or all of these objects.

CREATE TABLE IF NOT EXISTS `UserSelfReminder` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `message` VARCHAR(500) NOT NULL,
    `remindMeAtTime` DATETIME(3) NOT NULL,
    `reminderSent` BOOLEAN NOT NULL,
    `StartTimeReminderSent` BOOLEAN NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @oasis_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'userselfreminder' AND column_name = 'message'
    AND data_type = 'varchar' AND character_maximum_length < 500),
    'ALTER TABLE `UserSelfReminder` MODIFY `message` VARCHAR(500) NOT NULL', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;


SET @oasis_ddl = IF(NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'guildconfig' AND column_name = 'mediaEventCalenderMessageId'),
    'ALTER TABLE `guildconfig` ADD COLUMN `mediaEventCalenderMessageId` VARCHAR(191) NULL', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;


SET @oasis_ddl = IF(NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'guildconfig' AND column_name = 'publishingMediaChannelId'),
    'ALTER TABLE `guildconfig` ADD COLUMN `publishingMediaChannelId` VARCHAR(191) NULL', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;


SET @oasis_ddl = IF(NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'event' AND column_name = 'googleEventId'),
    'ALTER TABLE `event` ADD COLUMN `googleEventId` VARCHAR(191) NULL', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;


SET @oasis_ddl = IF(NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'event' AND column_name = 'publishedAt'),
    'ALTER TABLE `event` ADD COLUMN `publishedAt` DATETIME(3) NULL', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;
