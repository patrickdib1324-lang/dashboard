package com.biplatform.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * All dashboard queries live here as parameterized SQL.
 * The browser never sends raw SQL — it only picks a dashboard + a date range (days).
 */
@Service
public class DashboardService {

    private final JdbcTemplate jdbc;

    public DashboardService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ---------- SALES ----------

    /** KPI headline numbers for the sales dashboard. */
    public Map<String, Object> salesSummary(int days) {
        return jdbc.queryForMap("""
            SELECT
              COALESCE(SUM(total), 0)            AS revenue,
              COUNT(*)                           AS orders,
              COALESCE(ROUND(AVG(total), 2), 0)  AS avg_order_value
            FROM sales
            WHERE sold_at >= now() - (? || ' days')::interval
            """, days);
    }

    /** Revenue per day for the line chart. */
    public List<Map<String, Object>> revenueOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', sold_at)::date AS day,
                   SUM(total) AS revenue
            FROM sales
            WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1
            """, days);
    }

    /** Top products by revenue (bar chart). */
    public List<Map<String, Object>> topProducts(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name,
                   SUM(si.quantity * si.unit_price) AS revenue,
                   SUM(si.quantity)                 AS units
            FROM sale_items si
            JOIN sales s    ON s.id = si.sale_id
            JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.name
            ORDER BY revenue DESC
            LIMIT ?
            """, days, limit);
    }

    /** Revenue split by product category (pie chart). */
    public List<Map<String, Object>> salesByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category,
                   SUM(si.quantity * si.unit_price) AS revenue
            FROM sale_items si
            JOIN sales s    ON s.id = si.sale_id
            JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.category
            ORDER BY revenue DESC
            """, days);
    }

    // ---------- PURCHASES ----------

    public Map<String, Object> purchasesSummary(int days) {
        return jdbc.queryForMap("""
            SELECT
              COALESCE(SUM(total), 0)            AS spend,
              COUNT(*)                           AS orders,
              COALESCE(ROUND(AVG(total), 2), 0)  AS avg_order_value
            FROM purchases
            WHERE ordered_at >= now() - (? || ' days')::interval
            """, days);
    }

    public List<Map<String, Object>> spendOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', ordered_at)::date AS day,
                   SUM(total) AS spend
            FROM purchases
            WHERE ordered_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1
            """, days);
    }

    public List<Map<String, Object>> spendBySupplier(int days) {
        return jdbc.queryForList("""
            SELECT sup.name AS supplier,
                   SUM(pu.total) AS spend
            FROM purchases pu
            JOIN suppliers sup ON sup.id = pu.supplier_id
            WHERE pu.ordered_at >= now() - (? || ' days')::interval
            GROUP BY sup.name
            ORDER BY spend DESC
            """, days);
    }

    // ---------- STOCK ----------

    /*
     * Stock is reconstructed AS OF a point in time from the full movement history,
     * so the date range works: quantity(asOf) = SUM(change_qty) for movements up to
     * (now - days). Smaller range = more recent; 180 ≈ opening stock.
     */
    private static final String ASOF_QTY = """
        (SELECT product_id, SUM(change_qty) AS qty
         FROM stock_movements
         WHERE created_at <= now() - (? || ' days')::interval
         GROUP BY product_id)""";

    public Map<String, Object> stockSummary(int days) {
        return jdbc.queryForMap("""
            SELECT
              COALESCE(SUM(q.qty), 0)                        AS total_units,
              COALESCE(SUM(q.qty * p.cost_price), 0)         AS stock_value,
              COUNT(*) FILTER (WHERE q.qty <= p.reorder_level) AS low_stock_count
            FROM products p
            JOIN """ + ASOF_QTY + """
            q ON q.product_id = p.id
            """, days);
    }

    /** Products at or below their reorder level — the actionable list. */
    public List<Map<String, Object>> lowStock(int days) {
        return jdbc.queryForList("""
            SELECT p.sku, p.name, p.category,
                   q.qty AS quantity, p.reorder_level
            FROM products p
            JOIN """ + ASOF_QTY + """
            q ON q.product_id = p.id
            WHERE q.qty <= p.reorder_level
            ORDER BY q.qty ASC
            """, days);
    }

    /** Stock value grouped by category (bar chart). */
    public List<Map<String, Object>> stockByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category,
                   SUM(q.qty)                AS units,
                   SUM(q.qty * p.cost_price) AS value
            FROM products p
            JOIN """ + ASOF_QTY + """
            q ON q.product_id = p.id
            GROUP BY p.category
            ORDER BY value DESC
            """, days);
    }

    // ---------- EXTRA SALES CHARTS ----------

    /** Number of orders per day (line chart). */
    public List<Map<String, Object>> ordersOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', sold_at)::date AS day,
                   COUNT(*) AS orders
            FROM sales
            WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1
            """, days);
    }

    /** Top customers by revenue (bar chart). */
    public List<Map<String, Object>> topCustomers(int days, int limit) {
        return jdbc.queryForList("""
            SELECT c.name, SUM(s.total) AS revenue
            FROM sales s
            JOIN customers c ON c.id = s.customer_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY c.name
            ORDER BY revenue DESC
            LIMIT ?
            """, days, limit);
    }

    /** Revenue by day of week (bar chart). */
    public List<Map<String, Object>> salesByWeekday(int days) {
        return jdbc.queryForList("""
            SELECT trim(to_char(sold_at, 'Day')) AS weekday,
                   SUM(total) AS revenue
            FROM sales
            WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY trim(to_char(sold_at, 'Day')), extract(dow from sold_at)
            ORDER BY extract(dow from sold_at)
            """, days);
    }

    // ---------- EXTRA PURCHASES CHARTS ----------

    /** Purchase spend by product category (bar chart). */
    public List<Map<String, Object>> purchasesByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category,
                   SUM(pi.quantity * pi.unit_cost) AS spend
            FROM purchase_items pi
            JOIN purchases pu ON pu.id = pi.purchase_id
            JOIN products p   ON p.id = pi.product_id
            WHERE pu.ordered_at >= now() - (? || ' days')::interval
            GROUP BY p.category
            ORDER BY spend DESC
            """, days);
    }

    /** Most-purchased products by spend (bar chart). */
    public List<Map<String, Object>> topPurchasedProducts(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name,
                   SUM(pi.quantity * pi.unit_cost) AS spend,
                   SUM(pi.quantity)                AS units
            FROM purchase_items pi
            JOIN purchases pu ON pu.id = pi.purchase_id
            JOIN products p   ON p.id = pi.product_id
            WHERE pu.ordered_at >= now() - (? || ' days')::interval
            GROUP BY p.name
            ORDER BY spend DESC
            LIMIT ?
            """, days, limit);
    }

    // ---------- EXTRA STOCK CHARTS ----------

    /** Top products by stock value (bar chart). */
    public List<Map<String, Object>> topStockValue(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name,
                   q.qty AS quantity,
                   (q.qty * p.cost_price) AS value
            FROM products p
            JOIN """ + ASOF_QTY + """
            q ON q.product_id = p.id
            ORDER BY value DESC
            LIMIT ?
            """, days, limit);
    }

    /** Healthy vs low-stock product counts (pie chart). */
    public List<Map<String, Object>> stockHealth(int days) {
        return jdbc.queryForList("""
            SELECT CASE WHEN q.qty <= p.reorder_level THEN 'Low stock'
                        ELSE 'Healthy' END AS status,
                   COUNT(*) AS products
            FROM products p
            JOIN """ + ASOF_QTY + """
            q ON q.product_id = p.id
            GROUP BY 1
            """, days);
    }

    // ---------- MORE CHARTS ----------

    /** Profit (revenue - cost) by category (bar chart). */
    public List<Map<String, Object>> profitByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category,
                   SUM(si.quantity * (si.unit_price - p.cost_price)) AS profit
            FROM sale_items si
            JOIN sales s    ON s.id = si.sale_id
            JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.category
            ORDER BY profit DESC
            """, days);
    }

    /** Units sold by category (bar chart). */
    public List<Map<String, Object>> unitsByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category, SUM(si.quantity) AS units
            FROM sale_items si
            JOIN sales s    ON s.id = si.sale_id
            JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.category
            ORDER BY units DESC
            """, days);
    }

    /** Purchase orders per day (line chart). */
    public List<Map<String, Object>> purchaseOrdersOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', ordered_at)::date AS day, COUNT(*) AS orders
            FROM purchases
            WHERE ordered_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1
            """, days);
    }

    /** Number of products per category (bar chart). */
    public List<Map<String, Object>> productsByCategory() {
        return jdbc.queryForList("""
            SELECT category, COUNT(*) AS products
            FROM products
            GROUP BY category
            ORDER BY products DESC
            """);
    }

    /** Daily revenue vs purchase spend, aligned by day (multi-series line). */
    public List<Map<String, Object>> revenueVsSpend(int days) {
        return jdbc.queryForList("""
            WITH d AS (
              SELECT generate_series(
                (now() - (? || ' days')::interval)::date, now()::date, interval '1 day'
              )::date AS day
            )
            SELECT d.day,
                   COALESCE((SELECT SUM(total) FROM sales s
                             WHERE s.sold_at::date = d.day), 0) AS revenue,
                   COALESCE((SELECT SUM(total) FROM purchases pu
                             WHERE pu.ordered_at::date = d.day), 0) AS spend
            FROM d ORDER BY d.day
            """, days);
    }

    // ========== INSIGHTS: 21 more charts ==========

    // --- sales trends ---
    public List<Map<String, Object>> monthlyRevenue(int days) {
        return jdbc.queryForList("""
            SELECT to_char(date_trunc('month', sold_at), 'YYYY-MM') AS month, SUM(total) AS revenue
            FROM sales WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1""", days);
    }

    public List<Map<String, Object>> cumulativeRevenue(int days) {
        return jdbc.queryForList("""
            SELECT day, SUM(revenue) OVER (ORDER BY day) AS cumulative
            FROM (SELECT date_trunc('day', sold_at)::date AS day, SUM(total) AS revenue
                  FROM sales WHERE sold_at >= now() - (? || ' days')::interval
                  GROUP BY 1) t ORDER BY day""", days);
    }

    public List<Map<String, Object>> avgOrderValueOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', sold_at)::date AS day, ROUND(AVG(total), 2) AS avg_value
            FROM sales WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1""", days);
    }

    public List<Map<String, Object>> ordersByHour(int days) {
        return jdbc.queryForList("""
            SELECT extract(hour from sold_at)::int AS hour, COUNT(*) AS orders
            FROM sales WHERE sold_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1""", days);
    }

    public List<Map<String, Object>> topProductsByUnits(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name, SUM(si.quantity) AS units
            FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.name ORDER BY units DESC LIMIT ?""", days, limit);
    }

    public List<Map<String, Object>> worstProducts(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name, SUM(si.quantity * si.unit_price) AS revenue
            FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.name ORDER BY revenue ASC LIMIT ?""", days, limit);
    }

    public List<Map<String, Object>> salesCountByCategory(int days) {
        return jdbc.queryForList("""
            SELECT p.category, COUNT(*) AS line_items
            FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
            WHERE s.sold_at >= now() - (? || ' days')::interval
            GROUP BY p.category ORDER BY line_items DESC""", days);
    }

    // --- purchase trends ---
    public List<Map<String, Object>> monthlySpend(int days) {
        return jdbc.queryForList("""
            SELECT to_char(date_trunc('month', ordered_at), 'YYYY-MM') AS month, SUM(total) AS spend
            FROM purchases WHERE ordered_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1""", days);
    }

    public List<Map<String, Object>> avgPurchaseValueOverTime(int days) {
        return jdbc.queryForList("""
            SELECT date_trunc('day', ordered_at)::date AS day, ROUND(AVG(total), 2) AS avg_value
            FROM purchases WHERE ordered_at >= now() - (? || ' days')::interval
            GROUP BY 1 ORDER BY 1""", days);
    }

    public List<Map<String, Object>> ordersBySupplier(int days) {
        return jdbc.queryForList("""
            SELECT sup.name AS supplier, COUNT(*) AS orders
            FROM purchases pu JOIN suppliers sup ON sup.id = pu.supplier_id
            WHERE pu.ordered_at >= now() - (? || ' days')::interval
            GROUP BY sup.name ORDER BY orders DESC""", days);
    }

    public List<Map<String, Object>> topPurchasedByUnits(int days, int limit) {
        return jdbc.queryForList("""
            SELECT p.name, SUM(pi.quantity) AS units
            FROM purchase_items pi JOIN purchases pu ON pu.id = pi.purchase_id JOIN products p ON p.id = pi.product_id
            WHERE pu.ordered_at >= now() - (? || ' days')::interval
            GROUP BY p.name ORDER BY units DESC LIMIT ?""", days, limit);
    }

    public List<Map<String, Object>> cumulativeSpend(int days) {
        return jdbc.queryForList("""
            SELECT day, SUM(spend) OVER (ORDER BY day) AS cumulative
            FROM (SELECT date_trunc('day', ordered_at)::date AS day, SUM(total) AS spend
                  FROM purchases WHERE ordered_at >= now() - (? || ' days')::interval
                  GROUP BY 1) t ORDER BY day""", days);
    }

    // --- stock & product analytics ---
    public List<Map<String, Object>> stockQtyDistribution() {
        return jdbc.queryForList("""
            SELECT CASE WHEN quantity <= 0 THEN '0'
                        WHEN quantity < 50 THEN '1-49'
                        WHEN quantity < 100 THEN '50-99'
                        WHEN quantity < 200 THEN '100-199'
                        ELSE '200+' END AS bucket,
                   COUNT(*) AS products
            FROM inventory GROUP BY 1 ORDER BY MIN(quantity)""");
    }

    public List<Map<String, Object>> lowestStock(int limit) {
        return jdbc.queryForList("""
            SELECT p.name, i.quantity
            FROM inventory i JOIN products p ON p.id = i.product_id
            ORDER BY i.quantity ASC LIMIT ?""", limit);
    }

    public List<Map<String, Object>> avgPriceByCategory() {
        return jdbc.queryForList("""
            SELECT category, ROUND(AVG(unit_price), 2) AS avg_price
            FROM products GROUP BY category ORDER BY avg_price DESC""");
    }

    public List<Map<String, Object>> avgCostByCategory() {
        return jdbc.queryForList("""
            SELECT category, ROUND(AVG(cost_price), 2) AS avg_cost
            FROM products GROUP BY category ORDER BY avg_cost DESC""");
    }

    public List<Map<String, Object>> avgMarginByCategory() {
        return jdbc.queryForList("""
            SELECT category, ROUND(AVG(unit_price - cost_price), 2) AS avg_margin
            FROM products GROUP BY category ORDER BY avg_margin DESC""");
    }

    public List<Map<String, Object>> potentialRevenueByCategory() {
        return jdbc.queryForList("""
            SELECT p.category, SUM(i.quantity * p.unit_price) AS potential_revenue
            FROM inventory i JOIN products p ON p.id = i.product_id
            GROUP BY p.category ORDER BY potential_revenue DESC""");
    }

    public List<Map<String, Object>> potentialProfitByCategory() {
        return jdbc.queryForList("""
            SELECT p.category, SUM(i.quantity * (p.unit_price - p.cost_price)) AS potential_profit
            FROM inventory i JOIN products p ON p.id = i.product_id
            GROUP BY p.category ORDER BY potential_profit DESC""");
    }

    public List<Map<String, Object>> productsByReorderLevel() {
        return jdbc.queryForList("""
            SELECT reorder_level, COUNT(*) AS products
            FROM products GROUP BY reorder_level ORDER BY reorder_level""");
    }

    public List<Map<String, Object>> priceVsCost(int limit) {
        return jdbc.queryForList("""
            SELECT name, unit_price, cost_price
            FROM products ORDER BY unit_price DESC LIMIT ?""", limit);
    }
}
