CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', business_id TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS contacts (id TEXT PRIMARY KEY, name TEXT NOT NULL, contact_type TEXT NOT NULL, phone TEXT UNIQUE, balance REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'USD', account_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS whatsapp_integrations (id TEXT PRIMARY KEY, provider TEXT NOT NULL, token_encrypted TEXT NOT NULL, instance_id TEXT, phone_number_id TEXT, verify_token_encrypted TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS agent_cash_collections (id TEXT PRIMARY KEY, driver_id TEXT NOT NULL, merchant_id TEXT, amount REAL NOT NULL, currency TEXT NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', raw_message TEXT, confirmed_by TEXT, confirmed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS agent_orders (id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE licenses ADD COLUMN expires_at TEXT;
CREATE INDEX IF NOT EXISTS idx_contacts_phone ON contacts(phone);
CREATE INDEX IF NOT EXISTS idx_collections_status ON agent_cash_collections(status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON agent_orders(status, created_at);
