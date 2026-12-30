CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, parent_id TEXT, code TEXT NOT NULL, name TEXT NOT NULL, account_type TEXT NOT NULL, currency TEXT NOT NULL, is_cash_account INTEGER NOT NULL DEFAULT 0, is_sham_cash INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS journal_lines (id TEXT PRIMARY KEY, journal_entry_id TEXT NOT NULL, account_id TEXT NOT NULL, debit REAL NOT NULL DEFAULT 0, credit REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL, exchange_rate REAL NOT NULL DEFAULT 1, memo TEXT);
CREATE TABLE IF NOT EXISTS invoice_payments (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL, method TEXT NOT NULL, amount REAL NOT NULL, currency TEXT NOT NULL, account_id TEXT);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
