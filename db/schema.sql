-- وَثيق — مخطط محاسبي أولي
-- ملاحظة: طبقة التشغيل الحالية تستخدم قاعدة Manus المُدارة. يُحافظ على أسماء الجداول
-- وعقودها مستقلة لتسهيل نقلها لاحقاً إلى Cloudflare D1/SQLite.

CREATE TABLE IF NOT EXISTS settings (
  id VARCHAR(36) PRIMARY KEY,
  business_name VARCHAR(160) NOT NULL,
  business_type VARCHAR(32) NOT NULL DEFAULT 'pos',
  logo_url TEXT,
  base_currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  exchange_rates JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts (
  id VARCHAR(36) PRIMARY KEY,
  parent_id VARCHAR(36) NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  account_type VARCHAR(24) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  is_cash_account BOOLEAN NOT NULL DEFAULT FALSE,
  is_sham_cash BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY accounts_code_currency (code, currency),
  FOREIGN KEY (parent_id) REFERENCES accounts(id)
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id VARCHAR(36) PRIMARY KEY,
  entry_number VARCHAR(32) NOT NULL UNIQUE,
  entry_date DATE NOT NULL,
  description VARCHAR(255) NOT NULL,
  source_type VARCHAR(32),
  source_id VARCHAR(36),
  created_by VARCHAR(36),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journal_lines (
  id VARCHAR(36) PRIMARY KEY,
  journal_entry_id VARCHAR(36) NOT NULL,
  account_id VARCHAR(36) NOT NULL,
  debit DECIMAL(20, 6) NOT NULL DEFAULT 0,
  credit DECIMAL(20, 6) NOT NULL DEFAULT 0,
  currency VARCHAR(3) NOT NULL,
  exchange_rate DECIMAL(20, 8) NOT NULL DEFAULT 1,
  memo VARCHAR(255),
  FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
  FOREIGN KEY (account_id) REFERENCES accounts(id),
  CHECK (debit >= 0 AND credit >= 0),
  CHECK (NOT (debit > 0 AND credit > 0))
);

CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(36) PRIMARY KEY,
  sku VARCHAR(64) NOT NULL UNIQUE,
  barcode VARCHAR(64),
  name VARCHAR(160) NOT NULL,
  purchase_price_usd DECIMAL(20, 6) NOT NULL DEFAULT 0,
  sale_price_usd DECIMAL(20, 6) NOT NULL DEFAULT 0,
  sale_price_syp DECIMAL(20, 6) NOT NULL DEFAULT 0,
  quantity DECIMAL(20, 6) NOT NULL DEFAULT 0,
  reorder_level DECIMAL(20, 6) NOT NULL DEFAULT 0,
  unit VARCHAR(24) NOT NULL DEFAULT 'قطعة',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contacts (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  contact_type VARCHAR(24) NOT NULL,
  phone VARCHAR(40),
  account_id VARCHAR(36),
  balance DECIMAL(20, 6) NOT NULL DEFAULT 0,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (account_id) REFERENCES accounts(id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(36) PRIMARY KEY,
  invoice_number VARCHAR(32) NOT NULL UNIQUE,
  invoice_type VARCHAR(16) NOT NULL,
  contact_id VARCHAR(36),
  subtotal DECIMAL(20, 6) NOT NULL DEFAULT 0,
  discount DECIMAL(20, 6) NOT NULL DEFAULT 0,
  total DECIMAL(20, 6) NOT NULL DEFAULT 0,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  payment_status VARCHAR(24) NOT NULL DEFAULT 'paid',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contact_id) REFERENCES contacts(id)
);

CREATE TABLE IF NOT EXISTS invoice_payments (
  id VARCHAR(36) PRIMARY KEY,
  invoice_id VARCHAR(36) NOT NULL,
  method VARCHAR(24) NOT NULL,
  amount DECIMAL(20, 6) NOT NULL,
  currency VARCHAR(3) NOT NULL,
  account_id VARCHAR(36),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  FOREIGN KEY (account_id) REFERENCES accounts(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(36) PRIMARY KEY,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(36) NOT NULL,
  action VARCHAR(16) NOT NULL,
  user_id VARCHAR(36),
  payload JSON,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
