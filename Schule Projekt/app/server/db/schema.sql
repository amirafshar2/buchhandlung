-- Bücher der besonderen Art – Datenbankschema für MySQL 8 (oder MariaDB 10.5+)
-- Der Server legt Datenbank und Tabellen beim Start selbst an („CREATE … IF NOT EXISTS“).
-- Man kann die Datei aber auch von Hand ausführen, z. B. in MySQL Workbench:
--   CREATE DATABASE buecher_shop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--   USE buecher_shop;
--   (danach den Rest dieser Datei)
-- Zeitpunkte stehen in UTC.

-- Bücher im Sortiment
CREATE TABLE IF NOT EXISTS `books` (
  `id`          VARCHAR(20)  NOT NULL,
  `title`       VARCHAR(200) NOT NULL,
  `author`      VARCHAR(200) NOT NULL,
  `category`    VARCHAR(200) NOT NULL,
  `isbn`        VARCHAR(32)  NOT NULL,
  `price_cents` INT          NOT NULL,
  `description` TEXT         NOT NULL,
  `stock`       INT          NOT NULL DEFAULT 0,
  `cover`       VARCHAR(255) NOT NULL DEFAULT '',
  `created_at`  DATETIME(3)  NOT NULL,
  `updated_at`  DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_books_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kundenkonten (Story 1–3, 13). Das Passwort wird nur als scrypt-Hash gespeichert.
CREATE TABLE IF NOT EXISTS `customers` (
  `id`            VARCHAR(20)  NOT NULL,
  `name`          VARCHAR(120) NOT NULL,
  `email`         VARCHAR(200) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `street`        VARCHAR(200) NOT NULL DEFAULT '',
  `zip`           VARCHAR(10)  NOT NULL DEFAULT '',
  `city`          VARCHAR(120) NOT NULL DEFAULT '',
  `created_at`    DATETIME(3)  NOT NULL,
  `updated_at`    DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_customers_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bestellungen (Story 13–17, 21). Die Lieferadresse wird je Bestellung festgehalten.
CREATE TABLE IF NOT EXISTS `orders` (
  `id`                 VARCHAR(20)  NOT NULL,
  `number`             VARCHAR(30)  NOT NULL,
  `customer_id`        VARCHAR(20)  NULL,
  `status`             VARCHAR(20)  NOT NULL,
  `customer_name`      VARCHAR(120) NOT NULL,
  `customer_email`     VARCHAR(200) NOT NULL,
  `customer_street`    VARCHAR(200) NOT NULL,
  `customer_zip`       VARCHAR(10)  NOT NULL,
  `customer_city`      VARCHAR(120) NOT NULL,
  `shipping`           VARCHAR(20)  NOT NULL,
  `payment`            VARCHAR(20)  NOT NULL,
  `subtotal_cents`     INT          NOT NULL,
  `shipping_cents`     INT          NOT NULL,
  `total_cents`        INT          NOT NULL,
  `estimated_delivery` DATE         NULL,
  `created_at`         DATETIME(3)  NOT NULL,
  `updated_at`         DATETIME(3)  NULL,
  `processing_at`      DATETIME(3)  NULL,
  `shipped_at`         DATETIME(3)  NULL,
  `delivered_at`       DATETIME(3)  NULL,
  `cancelled_at`       DATETIME(3)  NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_number` (`number`),
  KEY `idx_orders_customer` (`customer_id`),
  CONSTRAINT `fk_orders_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Positionen einer Bestellung. Titel/Autor/Preis sind eine Momentaufnahme zum Kaufzeitpunkt,
-- deshalb ohne Fremdschlüssel auf books (ein Buch darf später gelöscht werden).
CREATE TABLE IF NOT EXISTS `order_items` (
  `order_id`    VARCHAR(20)  NOT NULL,
  `pos`         INT          NOT NULL,
  `book_id`     VARCHAR(20)  NOT NULL,
  `title`       VARCHAR(200) NOT NULL,
  `author`      VARCHAR(200) NOT NULL,
  `price_cents` INT          NOT NULL,
  `qty`         INT          NOT NULL,
  PRIMARY KEY (`order_id`, `pos`),
  CONSTRAINT `fk_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bewertungen und Rezensionen (Story 18, 19): je Kunde und Buch genau eine.
CREATE TABLE IF NOT EXISTS `reviews` (
  `id`          VARCHAR(20)  NOT NULL,
  `book_id`     VARCHAR(20)  NOT NULL,
  `customer_id` VARCHAR(20)  NOT NULL,
  `author_name` VARCHAR(120) NOT NULL,
  `stars`       TINYINT      NOT NULL,
  `comment`     TEXT         NOT NULL,
  `created_at`  DATETIME(3)  NOT NULL,
  `updated_at`  DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reviews_book_customer` (`book_id`, `customer_id`),
  CONSTRAINT `fk_reviews_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Merkliste (Story 20)
CREATE TABLE IF NOT EXISTS `wishlist` (
  `id`          VARCHAR(20) NOT NULL,
  `customer_id` VARCHAR(20) NOT NULL,
  `book_id`     VARCHAR(20) NOT NULL,
  `created_at`  DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wishlist_customer_book` (`customer_id`, `book_id`),
  CONSTRAINT `fk_wishlist_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlist_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Autorenkonten: Autorinnen und Autoren stellen sich vor und reichen Bücher ein.
CREATE TABLE IF NOT EXISTS `authors` (
  `id`            VARCHAR(20)  NOT NULL,
  `name`          VARCHAR(120) NOT NULL,
  `email`         VARCHAR(200) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `city`          VARCHAR(120) NOT NULL DEFAULT '',
  `website`       VARCHAR(200) NOT NULL DEFAULT '',
  `bio`           TEXT         NOT NULL,
  `created_at`    DATETIME(3)  NOT NULL,
  `updated_at`    DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_authors_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Anfragen der Autoren: „Nimmt der Shop mein Buch ins Sortiment auf?“
-- Status: eingereicht → in Prüfung → angenommen | abgelehnt (oder vom Autor zurückgezogen).
-- Bei „angenommen“ legt der Shop das Buch an und merkt sich dessen ID (book_id).
CREATE TABLE IF NOT EXISTS `author_requests` (
  `id`           VARCHAR(20)  NOT NULL,
  `number`       VARCHAR(30)  NOT NULL,
  `author_id`    VARCHAR(20)  NOT NULL,
  `title`        VARCHAR(200) NOT NULL,
  `category`     VARCHAR(200) NOT NULL,
  `isbn`         VARCHAR(32)  NOT NULL DEFAULT '',
  `description`  TEXT         NOT NULL,
  `sample`       TEXT         NOT NULL,
  `message`      TEXT         NOT NULL,
  `price_cents`  INT          NOT NULL,
  `copies`       INT          NOT NULL,
  `status`       VARCHAR(20)  NOT NULL,
  `admin_note`   TEXT         NOT NULL,
  `book_id`      VARCHAR(20)  NULL,
  `created_at`   DATETIME(3)  NOT NULL,
  `updated_at`   DATETIME(3)  NOT NULL,
  `reviewed_at`  DATETIME(3)  NULL,
  `decided_at`   DATETIME(3)  NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_requests_number` (`number`),
  KEY `idx_requests_author` (`author_id`),
  CONSTRAINT `fk_requests_author` FOREIGN KEY (`author_id`) REFERENCES `authors` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_requests_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Anmeldungen (Kunde, Autor oder Admin). Gespeichert wird nur der SHA-256-Hash des Tokens.
CREATE TABLE IF NOT EXISTS `sessions` (
  `id`          VARCHAR(64) NOT NULL,
  `role`        VARCHAR(10) NOT NULL,
  `customer_id` VARCHAR(20) NULL,
  `author_id`   VARCHAR(20) NULL,
  `expires_at`  DATETIME(3) NOT NULL,
  `created_at`  DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_sessions_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sessions_author` FOREIGN KEY (`author_id`) REFERENCES `authors` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Links zum Zurücksetzen des Passworts (Story 3), 1 Stunde gültig, nur einmal benutzbar.
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id`          VARCHAR(64) NOT NULL,
  `customer_id` VARCHAR(20) NOT NULL,
  `expires_at`  DATETIME(3) NOT NULL,
  `used_at`     DATETIME(3) NULL,
  `created_at`  DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_resets_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Versendete E-Mails (Story 3, 16, 21). Ein lokaler Shop hat keinen Mailserver, deshalb landen
-- die Mails hier und sind im Demo-Postfach des Shops (#/postfach) lesbar.
CREATE TABLE IF NOT EXISTS `mails` (
  `id`         VARCHAR(20)  NOT NULL,
  `recipient`  VARCHAR(200) NOT NULL,
  `subject`    VARCHAR(200) NOT NULL,
  `body`       TEXT         NOT NULL,
  `created_at` DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mails_recipient` (`recipient`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kleine Verwaltungstabelle, z. B. ob die Startdaten schon eingespielt wurden.
CREATE TABLE IF NOT EXISTS `meta` (
  `name` VARCHAR(50)  NOT NULL,
  `wert` VARCHAR(200) NOT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
