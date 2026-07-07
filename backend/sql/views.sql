-- Flat, pre-joined views that power the no-SQL Builder.
-- Each row is one fact; users group/aggregate these without writing joins.
-- Run:  psql -U postgres -d bi_platform -f sql/views.sql

CREATE OR REPLACE VIEW v_sales AS
SELECT s.id            AS sale_id,
       s.sold_at,
       s.total         AS order_total,
       c.name          AS customer,
       p.category,
       p.name          AS product,
       p.sku,
       si.quantity,
       si.unit_price,
       (si.quantity * si.unit_price)                  AS revenue,
       (si.quantity * (si.unit_price - p.cost_price)) AS profit
FROM sales s
JOIN sale_items si ON si.sale_id = s.id
JOIN products p    ON p.id = si.product_id
LEFT JOIN customers c ON c.id = s.customer_id;

CREATE OR REPLACE VIEW v_purchases AS
SELECT pu.id          AS purchase_id,
       pu.ordered_at,
       pu.total        AS order_total,
       sup.name        AS supplier,
       p.category,
       p.name          AS product,
       p.sku,
       pi.quantity,
       pi.unit_cost,
       (pi.quantity * pi.unit_cost) AS spend
FROM purchases pu
JOIN purchase_items pi ON pi.purchase_id = pu.id
JOIN products p        ON p.id = pi.product_id
LEFT JOIN suppliers sup ON sup.id = pu.supplier_id;

CREATE OR REPLACE VIEW v_stock AS
SELECT p.sku,
       p.name      AS product,
       p.category,
       p.unit_price,
       p.cost_price,
       p.reorder_level,
       i.quantity,
       (i.quantity * p.cost_price)                   AS stock_value,
       (i.quantity * (p.unit_price - p.cost_price))  AS potential_profit
FROM inventory i
JOIN products p ON p.id = i.product_id;
