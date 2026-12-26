-- Reject invalid legacy values instead of converting them to empty enum entries.
SET @oasis_mode = @@SESSION.sql_mode;
SET SESSION sql_mode = CONCAT_WS(',', NULLIF(@oasis_mode, ''), 'STRICT_ALL_TABLES');
ALTER TABLE `Event`
    MODIFY `type` ENUM('DISCORD', 'VRCHAT') NOT NULL,
    MODIFY `subtype` ENUM('CINEMA', 'GAMING', 'WELLNESS', 'ART', 'SOCIAL') NOT NULL;
SET SESSION sql_mode = @oasis_mode;

SET @oasis_ddl = IF(NOT EXISTS (SELECT 1 FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'event' AND index_name = 'Event_guildId_published_startTime_idx'),
    'CREATE INDEX `Event_guildId_published_startTime_idx` ON `Event`(`guildId`, `published`, `startTime`)', 'DO 0');
PREPARE oasis_stmt FROM @oasis_ddl;
EXECUTE oasis_stmt;
DEALLOCATE PREPARE oasis_stmt;
