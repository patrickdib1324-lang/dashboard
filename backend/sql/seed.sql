-- Sample data so the dashboards show something immediately.
-- Run AFTER schema.sql:  psql -U <user> -d <db> -f sql/seed.sql

-- Customers & suppliers
INSERT INTO customers (name, email)
SELECT 'Customer ' || g, 'customer' || g || '@example.com'
FROM generate_series(1, 40) g;

INSERT INTO suppliers (name, email)
SELECT 'Supplier ' || g, 'supplier' || g || '@example.com'
FROM generate_series(1, 8) g;

-- Products across a few categories
INSERT INTO products (sku, name, category, unit_price, cost_price, reorder_level)
SELECT
  'SKU-' || lpad(g::text, 4, '0'),
  'Product ' || g,
  (ARRAY['Electronics','Clothing','Food','Tools','Home'])[1 + (g % 5)],
  round((20 + random() * 480)::numeric, 2),                       -- sell price
  round((10 + random() * 200)::numeric, 2),                       -- cost price
  (ARRAY[5, 10, 15, 20, 25])[1 + (g % 5)]
FROM generate_series(1, 60) g;

-- Opening stock for every product
INSERT INTO inventory (product_id, quantity)
SELECT id, (random() * 200)::int FROM products;

INSERT INTO stock_movements (product_id, change_qty, reason, created_at)
SELECT product_id, quantity, 'adjustment', now() - interval '180 days'
FROM inventory;

-- ---- SALES: ~1500 orders spread over the last 180 days ----
DO $$
DECLARE
  s_id INT;
  p_id INT;
  qty  INT;
  price NUMERIC(12,2);
  n_items INT;
  i INT;
  ord_date TIMESTAMPTZ;
BEGIN
  FOR k IN 1..1500 LOOP
    ord_date := now() - (random() * 180 || ' days')::interval;
    INSERT INTO sales (customer_id, sold_at, total)
      VALUES (1 + (random() * 39)::int, ord_date, 0)
      RETURNING id INTO s_id;

    n_items := 1 + (random() * 4)::int;
    FOR i IN 1..n_items LOOP
      p_id  := 1 + (random() * 59)::int;
      qty   := 1 + (random() * 5)::int;
      SELECT unit_price INTO price FROM products WHERE id = p_id;
      INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
        VALUES (s_id, p_id, qty, price);
      INSERT INTO stock_movements (product_id, change_qty, reason, created_at)
        VALUES (p_id, -qty, 'sale', ord_date);
      UPDATE inventory SET quantity = quantity - qty WHERE product_id = p_id;
    END LOOP;

    UPDATE sales SET total = (
      SELECT COALESCE(SUM(quantity * unit_price), 0) FROM sale_items WHERE sale_id = s_id
    ) WHERE id = s_id;
  END LOOP;
END $$;

-- ---- PURCHASES: ~400 orders spread over the last 180 days ----
DO $$
DECLARE
  pu_id INT;
  p_id INT;
  qty  INT;
  cost NUMERIC(12,2);
  n_items INT;
  i INT;
  ord_date TIMESTAMPTZ;
BEGIN
  FOR k IN 1..400 LOOP
    ord_date := now() - (random() * 180 || ' days')::interval;
    INSERT INTO purchases (supplier_id, ordered_at, total)
      VALUES (1 + (random() * 7)::int, ord_date, 0)
      RETURNING id INTO pu_id;

    n_items := 1 + (random() * 3)::int;
    FOR i IN 1..n_items LOOP
      p_id  := 1 + (random() * 59)::int;
      qty   := 10 + (random() * 90)::int;
      SELECT cost_price INTO cost FROM products WHERE id = p_id;
      INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost)
        VALUES (pu_id, p_id, qty, cost);
      INSERT INTO stock_movements (product_id, change_qty, reason, created_at)
        VALUES (p_id, qty, 'purchase', ord_date);
      UPDATE inventory SET quantity = quantity + qty WHERE product_id = p_id;
    END LOOP;

    UPDATE purchases SET total = (
      SELECT COALESCE(SUM(quantity * unit_cost), 0) FROM purchase_items WHERE purchase_id = pu_id
    ) WHERE id = pu_id;
  END LOOP;
END $$;
