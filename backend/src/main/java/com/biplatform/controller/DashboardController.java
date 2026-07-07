package com.biplatform.controller;

import com.biplatform.service.DashboardService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST API the React frontend calls.
 * `days` defaults to 90; the frontend changes it with the date-range selector.
 */
@RestController
@RequestMapping("/api")
public class DashboardController {

    private final DashboardService svc;

    public DashboardController(DashboardService svc) {
        this.svc = svc;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok");
    }

    // ----- Sales -----
    @GetMapping("/sales/summary")
    public Map<String, Object> salesSummary(@RequestParam(defaultValue = "90") int days) {
        return svc.salesSummary(days);
    }

    @GetMapping("/sales/revenue-over-time")
    public List<Map<String, Object>> revenueOverTime(@RequestParam(defaultValue = "90") int days) {
        return svc.revenueOverTime(days);
    }

    @GetMapping("/sales/top-products")
    public List<Map<String, Object>> topProducts(@RequestParam(defaultValue = "90") int days,
                                                 @RequestParam(defaultValue = "10") int limit) {
        return svc.topProducts(days, limit);
    }

    @GetMapping("/sales/by-category")
    public List<Map<String, Object>> salesByCategory(@RequestParam(defaultValue = "90") int days) {
        return svc.salesByCategory(days);
    }

    @GetMapping("/sales/orders-over-time")
    public List<Map<String, Object>> ordersOverTime(@RequestParam(defaultValue = "90") int days) {
        return svc.ordersOverTime(days);
    }

    @GetMapping("/sales/top-customers")
    public List<Map<String, Object>> topCustomers(@RequestParam(defaultValue = "90") int days,
                                                  @RequestParam(defaultValue = "10") int limit) {
        return svc.topCustomers(days, limit);
    }

    @GetMapping("/sales/by-weekday")
    public List<Map<String, Object>> salesByWeekday(@RequestParam(defaultValue = "90") int days) {
        return svc.salesByWeekday(days);
    }

    // ----- Purchases -----
    @GetMapping("/purchases/summary")
    public Map<String, Object> purchasesSummary(@RequestParam(defaultValue = "90") int days) {
        return svc.purchasesSummary(days);
    }

    @GetMapping("/purchases/spend-over-time")
    public List<Map<String, Object>> spendOverTime(@RequestParam(defaultValue = "90") int days) {
        return svc.spendOverTime(days);
    }

    @GetMapping("/purchases/by-supplier")
    public List<Map<String, Object>> spendBySupplier(@RequestParam(defaultValue = "90") int days) {
        return svc.spendBySupplier(days);
    }

    @GetMapping("/purchases/by-category")
    public List<Map<String, Object>> purchasesByCategory(@RequestParam(defaultValue = "90") int days) {
        return svc.purchasesByCategory(days);
    }

    @GetMapping("/purchases/top-products")
    public List<Map<String, Object>> topPurchasedProducts(@RequestParam(defaultValue = "90") int days,
                                                          @RequestParam(defaultValue = "10") int limit) {
        return svc.topPurchasedProducts(days, limit);
    }

    // ----- Stock (date-aware: reconstructed as of now - days) -----
    @GetMapping("/stock/summary")
    public Map<String, Object> stockSummary(@RequestParam(defaultValue = "90") int days) {
        return svc.stockSummary(days);
    }

    @GetMapping("/stock/low")
    public List<Map<String, Object>> lowStock(@RequestParam(defaultValue = "90") int days) {
        return svc.lowStock(days);
    }

    @GetMapping("/stock/by-category")
    public List<Map<String, Object>> stockByCategory(@RequestParam(defaultValue = "90") int days) {
        return svc.stockByCategory(days);
    }

    @GetMapping("/stock/top-value")
    public List<Map<String, Object>> topStockValue(@RequestParam(defaultValue = "90") int days,
                                                   @RequestParam(defaultValue = "10") int limit) {
        return svc.topStockValue(days, limit);
    }

    @GetMapping("/stock/health")
    public List<Map<String, Object>> stockHealth(@RequestParam(defaultValue = "90") int days) {
        return svc.stockHealth(days);
    }

    // ----- More charts -----
    @GetMapping("/sales/profit-by-category")
    public List<Map<String, Object>> profitByCategory(@RequestParam(defaultValue = "90") int days) {
        return svc.profitByCategory(days);
    }

    @GetMapping("/sales/units-by-category")
    public List<Map<String, Object>> unitsByCategory(@RequestParam(defaultValue = "90") int days) {
        return svc.unitsByCategory(days);
    }

    @GetMapping("/purchases/orders-over-time")
    public List<Map<String, Object>> purchaseOrdersOverTime(@RequestParam(defaultValue = "90") int days) {
        return svc.purchaseOrdersOverTime(days);
    }

    @GetMapping("/stock/products-by-category")
    public List<Map<String, Object>> productsByCategory() {
        return svc.productsByCategory();
    }

    @GetMapping("/overview/revenue-vs-spend")
    public List<Map<String, Object>> revenueVsSpend(@RequestParam(defaultValue = "90") int days) {
        return svc.revenueVsSpend(days);
    }

    // ===== Insights (21 more) =====
    @GetMapping("/insights/monthly-revenue")
    public List<Map<String, Object>> monthlyRevenue(@RequestParam(defaultValue = "90") int days) { return svc.monthlyRevenue(days); }

    @GetMapping("/insights/cumulative-revenue")
    public List<Map<String, Object>> cumulativeRevenue(@RequestParam(defaultValue = "90") int days) { return svc.cumulativeRevenue(days); }

    @GetMapping("/insights/avg-order-value")
    public List<Map<String, Object>> avgOrderValueOverTime(@RequestParam(defaultValue = "90") int days) { return svc.avgOrderValueOverTime(days); }

    @GetMapping("/insights/orders-by-hour")
    public List<Map<String, Object>> ordersByHour(@RequestParam(defaultValue = "90") int days) { return svc.ordersByHour(days); }

    @GetMapping("/insights/top-products-units")
    public List<Map<String, Object>> topProductsByUnits(@RequestParam(defaultValue = "90") int days, @RequestParam(defaultValue = "10") int limit) { return svc.topProductsByUnits(days, limit); }

    @GetMapping("/insights/worst-products")
    public List<Map<String, Object>> worstProducts(@RequestParam(defaultValue = "90") int days, @RequestParam(defaultValue = "10") int limit) { return svc.worstProducts(days, limit); }

    @GetMapping("/insights/sales-count-by-category")
    public List<Map<String, Object>> salesCountByCategory(@RequestParam(defaultValue = "90") int days) { return svc.salesCountByCategory(days); }

    @GetMapping("/insights/monthly-spend")
    public List<Map<String, Object>> monthlySpend(@RequestParam(defaultValue = "90") int days) { return svc.monthlySpend(days); }

    @GetMapping("/insights/avg-purchase-value")
    public List<Map<String, Object>> avgPurchaseValueOverTime(@RequestParam(defaultValue = "90") int days) { return svc.avgPurchaseValueOverTime(days); }

    @GetMapping("/insights/orders-by-supplier")
    public List<Map<String, Object>> ordersBySupplier(@RequestParam(defaultValue = "90") int days) { return svc.ordersBySupplier(days); }

    @GetMapping("/insights/top-purchased-units")
    public List<Map<String, Object>> topPurchasedByUnits(@RequestParam(defaultValue = "90") int days, @RequestParam(defaultValue = "10") int limit) { return svc.topPurchasedByUnits(days, limit); }

    @GetMapping("/insights/cumulative-spend")
    public List<Map<String, Object>> cumulativeSpend(@RequestParam(defaultValue = "90") int days) { return svc.cumulativeSpend(days); }

    @GetMapping("/insights/stock-distribution")
    public List<Map<String, Object>> stockQtyDistribution() { return svc.stockQtyDistribution(); }

    @GetMapping("/insights/lowest-stock")
    public List<Map<String, Object>> lowestStock(@RequestParam(defaultValue = "10") int limit) { return svc.lowestStock(limit); }

    @GetMapping("/insights/avg-price-by-category")
    public List<Map<String, Object>> avgPriceByCategory() { return svc.avgPriceByCategory(); }

    @GetMapping("/insights/avg-cost-by-category")
    public List<Map<String, Object>> avgCostByCategory() { return svc.avgCostByCategory(); }

    @GetMapping("/insights/avg-margin-by-category")
    public List<Map<String, Object>> avgMarginByCategory() { return svc.avgMarginByCategory(); }

    @GetMapping("/insights/potential-revenue")
    public List<Map<String, Object>> potentialRevenueByCategory() { return svc.potentialRevenueByCategory(); }

    @GetMapping("/insights/potential-profit")
    public List<Map<String, Object>> potentialProfitByCategory() { return svc.potentialProfitByCategory(); }

    @GetMapping("/insights/products-by-reorder")
    public List<Map<String, Object>> productsByReorderLevel() { return svc.productsByReorderLevel(); }

    @GetMapping("/insights/price-vs-cost")
    public List<Map<String, Object>> priceVsCost(@RequestParam(defaultValue = "30") int limit) { return svc.priceVsCost(limit); }
}
