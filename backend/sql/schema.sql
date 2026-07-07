-- BI Platform schema: sales, purchases, stock management
-- Run with: psql -U <user> -d <db> -f sql/schema.sql

DROP TABLE IF EXISTS sale_items, purchase_items, sales, purchases,
                     stock_movements, inventory, products, customers, suppliers CASCADE;

CREATE TABLE customers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE suppliers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id            SERIAL PRIMARY KEY,
  sku           TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  category      TEXT NOT NULL,
  unit_price    NUMERIC(12,2) NOT NULL,   -- sell price
  cost_price    NUMERIC(12,2) NOT NULL,   -- purchase cost
  reorder_level INT NOT NULL DEFAULT 10,  -- low-stock threshold
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Current stock snapshot (one row per product)
CREATE TABLE inventory (
  product_id  INT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  quantity    INT NOT NULL DEFAULT 0
);

-- Full history of every stock change (audit trail)
CREATE TABLE stock_movements (
  id          SERIAL PRIMARY KEY,
  product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  change_qty  INT NOT NULL,                -- +in / -out
  reason      TEXT NOT NULL,               -- 'purchase' | 'sale' | 'adjustment'
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sales (order header + line items)
CREATE TABLE sales (
  id          SERIAL PRIMARY KEY,
  customer_id INT REFERENCES customers(id),
  sold_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  total       NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE sale_items (
  id          SERIAL PRIMARY KEY,
  sale_id     INT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id  INT NOT NULL REFERENCES products(id),
  quantity    INT NOT NULL,
  unit_price  NUMERIC(12,2) NOT NULL
);

-- Purchases (order header + line items)
CREATE TABLE purchases (
  id          SERIAL PRIMARY KEY,
  supplier_id INT REFERENCES suppliers(id),
  ordered_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  total       NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE purchase_items (
  id          SERIAL PRIMARY KEY,
  purchase_id INT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id  INT NOT NULL REFERENCES products(id),
  quantity    INT NOT NULL,
  unit_cost   NUMERIC(12,2) NOT NULL
);

-- Indexes for the time-series dashboard queries
CREATE INDEX idx_sales_sold_at      ON sales(sold_at);
CREATE INDEX idx_purchases_ordered  ON purchases(ordered_at);
CREATE INDEX idx_sale_items_product ON sale_items(product_id);
CREATE INDEX idx_stock_mov_product  ON stock_movements(product_id, created_at);
