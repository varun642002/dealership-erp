-- ERP schema: the contract for ALL modules. Money = integer paise. Dates = ISO text (YYYY-MM-DD or full ISO timestamp).
-- Idempotent: every statement uses IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','manager','sales','inventory','service','accounts')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  must_change_pw INTEGER NOT NULL DEFAULT 0 CHECK (must_change_pw IN (0,1)),
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  session_version INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_name TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT CHECK (detail IS NULL OR json_valid(detail)),
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
-- append-only
CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sequences (
  name TEXT PRIMARY KEY,
  prefix TEXT NOT NULL,
  next_no INTEGER NOT NULL DEFAULT 1
);

-- Catalog ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('machine','part'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  brand TEXT,
  model TEXT,
  hp REAL,
  base_price INTEGER NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  gst_rate REAL NOT NULL DEFAULT 18 CHECK (gst_rate >= 0 AND gst_rate <= 100),
  hsn TEXT,
  serialized INTEGER NOT NULL DEFAULT 0 CHECK (serialized IN (0,1)),
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  purchase_price INTEGER NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  warranty_months INTEGER NOT NULL DEFAULT 0 CHECK (warranty_months >= 0),
  supplier_id INTEGER REFERENCES suppliers(id),
  capacity TEXT,
  lead_time_days INTEGER NOT NULL DEFAULT 14 CHECK (lead_time_days >= 0),
  safety_stock INTEGER NOT NULL DEFAULT 0 CHECK (safety_stock >= 0),
  opening_stock INTEGER NOT NULL DEFAULT 0 CHECK (opening_stock >= 0)
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);

CREATE TABLE IF NOT EXISTS machine_units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  serial_no TEXT,
  chassis_no TEXT NOT NULL UNIQUE,
  engine_no TEXT,
  mfg_year INTEGER,
  status TEXT NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock','reserved','sold','in_service')),
  cost INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0)
);
CREATE INDEX IF NOT EXISTS idx_units_product ON machine_units(product_id, status);

-- CRM ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  village TEXT,
  district TEXT,
  state TEXT,
  gstin TEXT,
  land_acres REAL CHECK (land_acres IS NULL OR land_acres >= 0),
  crops TEXT,
  email TEXT,
  farmer_type TEXT CHECK (farmer_type IS NULL OR farmer_type IN ('small_farmer','large_farmer','contractor','agri_business','institution')),
  preferred_machinery TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  product_id INTEGER REFERENCES products(id),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','quoted','won','lost')),
  budget INTEGER CHECK (budget IS NULL OR budget >= 0),
  assigned_to INTEGER REFERENCES users(id),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_enquiries_customer ON enquiries(customer_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);

CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enquiry_id INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  note TEXT,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  user_id INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_followups_due ON followups(done, due_date);

-- Sales --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  date TEXT NOT NULL,
  valid_until TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired','converted')),
  is_igst INTEGER NOT NULL DEFAULT 0 CHECK (is_igst IN (0,1)),
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_quotations_customer ON quotations(customer_id);
CREATE INDEX IF NOT EXISTS idx_quotations_date ON quotations(date);

CREATE TABLE IF NOT EXISTS quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  machine_unit_id INTEGER REFERENCES machine_units(id),
  description TEXT NOT NULL,
  hsn TEXT,
  qty INTEGER NOT NULL CHECK (qty > 0),
  rate INTEGER NOT NULL CHECK (rate >= 0),
  gst_rate REAL NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_qitems_quotation ON quotation_items(quotation_id);

CREATE TABLE IF NOT EXISTS sales_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  quotation_id INTEGER REFERENCES quotations(id),
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','confirmed','invoiced','cancelled')),
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_sorders_customer ON sales_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_sorders_date ON sales_orders(date);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  machine_unit_id INTEGER REFERENCES machine_units(id),
  description TEXT NOT NULL,
  hsn TEXT,
  qty INTEGER NOT NULL CHECK (qty > 0),
  rate INTEGER NOT NULL CHECK (rate >= 0),
  gst_rate REAL NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_soitems_order ON sales_order_items(sales_order_id);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  quotation_id INTEGER REFERENCES quotations(id),
  sales_order_id INTEGER REFERENCES sales_orders(id),
  date TEXT NOT NULL,
  is_igst INTEGER NOT NULL DEFAULT 0 CHECK (is_igst IN (0,1)),
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid','cancelled')),
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending','scheduled','delivered')),
  delivery_date TEXT,
  created_by INTEGER REFERENCES users(id),
  sale_type TEXT NOT NULL DEFAULT 'cash' CHECK (sale_type IN ('cash','credit','finance')),
  finance_provider TEXT,
  loan_amount INTEGER NOT NULL DEFAULT 0 CHECK (loan_amount >= 0),
  subsidy_scheme TEXT,
  subsidy_amount INTEGER NOT NULL DEFAULT 0 CHECK (subsidy_amount >= 0),
  district TEXT
);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(date);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_district ON invoices(district, date);

CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  machine_unit_id INTEGER REFERENCES machine_units(id),
  description TEXT NOT NULL,
  hsn TEXT,
  qty INTEGER NOT NULL CHECK (qty > 0),
  rate INTEGER NOT NULL CHECK (rate >= 0),
  gst_rate REAL NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_iitems_invoice ON invoice_items(invoice_id);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL CHECK (mode IN ('cash','upi','bank','cheque','finance')),
  ref_no TEXT,
  date TEXT NOT NULL,
  received_by INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(date);

-- Purchasing ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  gstin TEXT,
  phone TEXT,
  state TEXT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ordered','received','cancelled')),
  total INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  expected_date TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','reorder_recommendation'))
);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON purchase_orders(supplier_id);

CREATE TABLE IF NOT EXISTS purchase_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0)
);
CREATE INDEX IF NOT EXISTS idx_pitems_po ON purchase_items(po_id);

CREATE TABLE IF NOT EXISTS supplier_products (
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (supplier_id, product_id)
);

CREATE TABLE IF NOT EXISTS purchase_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
  supplier_invoice_no TEXT NOT NULL,
  date TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partial','paid'))
);
CREATE INDEX IF NOT EXISTS idx_pinv_po ON purchase_invoices(po_id);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty_delta INTEGER NOT NULL CHECK (qty_delta <> 0),
  type TEXT NOT NULL CHECK (type IN ('opening','purchase','sale','transfer','return','adjustment','service_use')),
  ref_type TEXT,
  ref_id INTEGER,
  user_id INTEGER REFERENCES users(id),
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_stockmv_product ON stock_movements(product_id, at);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  from_location TEXT NOT NULL,
  to_location TEXT NOT NULL,
  date TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_transfers_product ON stock_transfers(product_id);

CREATE TABLE IF NOT EXISTS sales_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  date TEXT NOT NULL,
  reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_sreturns_invoice ON sales_returns(invoice_id);

-- Service ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  machine_unit_id INTEGER REFERENCES machine_units(id),
  complaint TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'paid' CHECK (type IN ('paid','warranty','free_service')),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','inspection','in_progress','waiting_parts','completed','delivered')),
  registration_no TEXT,
  inspection_details TEXT,
  technician_id INTEGER REFERENCES users(id),
  labour INTEGER NOT NULL DEFAULT 0 CHECK (labour >= 0),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  opened_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at TEXT,
  delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_jobs_customer ON service_jobs(customer_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON service_jobs(status);

CREATE TABLE IF NOT EXISTS service_parts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES service_jobs(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  price INTEGER NOT NULL CHECK (price >= 0)
);
CREATE INDEX IF NOT EXISTS idx_sparts_job ON service_parts(job_id);

CREATE TABLE IF NOT EXISTS warranties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  machine_unit_id INTEGER NOT NULL REFERENCES machine_units(id),
  invoice_id INTEGER REFERENCES invoices(id),
  start TEXT NOT NULL,
  end TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_warranties_unit ON warranties(machine_unit_id);

-- Accounts -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL CHECK (mode IN ('cash','upi','bank','cheque')),
  note TEXT,
  user_id INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL CHECK (mode IN ('cash','upi','bank','cheque')),
  date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_suppay_po ON supplier_payments(po_id);

-- Demand forecasting -------------------------------------------------------
CREATE TABLE IF NOT EXISTS forecast_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('category','product')),
  scope_id INTEGER NOT NULL,
  horizon_months INTEGER NOT NULL CHECK (horizon_months > 0),
  selected_model TEXT CHECK (selected_model IS NULL OR selected_model IN ('ma','ses','holt_winters','arima','sarima')),
  run_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  run_by INTEGER REFERENCES users(id),
  train_end_month TEXT
);
CREATE INDEX IF NOT EXISTS idx_fruns_scope ON forecast_runs(scope_type, scope_id);

CREATE TABLE IF NOT EXISTS forecast_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES forecast_runs(id) ON DELETE CASCADE,
  model TEXT NOT NULL CHECK (model IN ('ma','ses','holt_winters','arima','sarima')),
  mae REAL,
  rmse REAL,
  mape REAL,
  is_selected INTEGER NOT NULL DEFAULT 0 CHECK (is_selected IN (0,1)),
  forecast_json TEXT CHECK (forecast_json IS NULL OR json_valid(forecast_json)),
  params_json TEXT CHECK (params_json IS NULL OR json_valid(params_json))
);
CREATE INDEX IF NOT EXISTS idx_fresults_run ON forecast_results(run_id);
