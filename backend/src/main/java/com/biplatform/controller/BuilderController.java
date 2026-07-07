package com.biplatform.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import javax.sql.DataSource;
import java.util.*;

/**
 * Powers the no-SQL visual Builder. The browser only sends field NAMES it picked
 * from the dropdowns; every name is validated against the live DB catalog before
 * being placed into SQL, so users can't inject anything.
 */
@RestController
@RequestMapping("/api")
public class BuilderController {

    private final JdbcTemplate jdbc;

    // Only these flat views are exposed as data sources.
    private static final Set<String> SOURCES = Set.of("v_sales", "v_purchases", "v_stock");
    private static final Set<String> AGGS = Set.of("count", "sum", "avg", "min", "max");
    private static final Set<String> GRAINS = Set.of("raw", "day", "week", "month");
    private static final Set<String> NUMERIC = Set.of("integer", "bigint", "smallint", "numeric", "double precision", "real");
    private static final Set<String> TIME = Set.of("date", "timestamp with time zone", "timestamp without time zone");
    // Allowed comparison operators for the optional HAVING filter on the aggregated value.
    private static final Set<String> HAVING_OPS = Set.of(">", ">=", "<", "<=", "=", "!=", "<>");

    public BuilderController(DataSource ds) {
        this.jdbc = new JdbcTemplate(ds);
        this.jdbc.setQueryTimeout(10);
        this.jdbc.setMaxRows(1000);
    }

    /** Column name -> role ("time" | "measure" | "dimension") for a source. */
    private Map<String, String> columnsOf(String source) {
        List<Map<String, Object>> cols = jdbc.queryForList(
            "SELECT column_name, data_type FROM information_schema.columns " +
            "WHERE table_schema = 'public' AND table_name = ? ORDER BY ordinal_position", source);
        Map<String, String> roles = new LinkedHashMap<>();
        for (Map<String, Object> c : cols) {
            String name = (String) c.get("column_name");
            String dt = (String) c.get("data_type");
            String role = TIME.contains(dt) ? "time" : NUMERIC.contains(dt) ? "measure" : "dimension";
            roles.put(name, role);
        }
        return roles;
    }

    /** Lists data sources and their fields so the UI can build dropdowns. */
    @GetMapping("/meta/sources")
    public List<Map<String, Object>> sources() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String src : List.of("v_sales", "v_purchases", "v_stock")) {
            List<Map<String, String>> fields = new ArrayList<>();
            columnsOf(src).forEach((name, role) -> fields.add(Map.of("name", name, "role", role)));
            out.add(Map.of("name", src, "fields", fields));
        }
        return out;
    }

    public record BuildSpec(String source, String dimension, String grain,
                            String aggregation, String measure,
                            String timeColumn, Integer days, Integer limit,
                            String havingOp, Double havingValue) {}

    /** Builds and runs an aggregation from validated selections. */
    @PostMapping("/build")
    public Map<String, Object> build(@RequestBody BuildSpec s) {
        try {
            if (s.source() == null || !SOURCES.contains(s.source()))
                return Map.of("error", "Unknown data source.");
            Map<String, String> cols = columnsOf(s.source());

            // --- dimension ---
            if (s.dimension() == null || !cols.containsKey(s.dimension()))
                return Map.of("error", "Pick a valid grouping field.");
            boolean dimIsTime = "time".equals(cols.get(s.dimension()));
            String grain = (s.grain() == null || !GRAINS.contains(s.grain())) ? "raw" : s.grain();
            String dimExpr;
            if (dimIsTime && !grain.equals("raw")) {
                dimExpr = grain.equals("month")
                    ? "to_char(date_trunc('month', \"" + s.dimension() + "\"), 'YYYY-MM')"
                    : "date_trunc('" + grain + "', \"" + s.dimension() + "\")::date";
            } else {
                dimExpr = "\"" + s.dimension() + "\"";
            }

            // --- measure / aggregation ---
            String agg = (s.aggregation() == null) ? "count" : s.aggregation().toLowerCase();
            if (!AGGS.contains(agg)) return Map.of("error", "Invalid aggregation.");
            String measExpr;
            if (agg.equals("count")) {
                measExpr = "COUNT(*)";
            } else {
                if (s.measure() == null || !cols.containsKey(s.measure()) || !"measure".equals(cols.get(s.measure())))
                    return Map.of("error", "Pick a numeric field to " + agg + ".");
                String m = "\"" + s.measure() + "\"";
                measExpr = agg.equals("avg") ? "ROUND(AVG(" + m + ")::numeric, 2)" : agg.toUpperCase() + "(" + m + ")";
            }

            // --- optional date filter ---
            String where = "";
            if (s.days() != null && s.days() > 0 && s.timeColumn() != null
                    && "time".equals(cols.get(s.timeColumn()))) {
                where = " WHERE \"" + s.timeColumn() + "\" >= now() - (" + (int) s.days() + " || ' days')::interval";
            }

            // --- optional HAVING filter on the aggregated value ---
            String having = "";
            if (s.havingOp() != null && !s.havingOp().isBlank() && s.havingValue() != null) {
                if (!HAVING_OPS.contains(s.havingOp())) return Map.of("error", "Invalid having operator.");
                having = " HAVING " + measExpr + " " + s.havingOp() + " " + s.havingValue();
            }

            int limit = (s.limit() == null) ? 50 : Math.max(1, Math.min(200, s.limit()));
            String order = dimIsTime ? "1 ASC" : "2 DESC NULLS LAST";

            String sql = "SELECT " + dimExpr + " AS label, " + measExpr + " AS value FROM \"" + s.source() + "\""
                       + where + " GROUP BY 1" + having + " ORDER BY " + order + " LIMIT " + limit;

            List<Map<String, Object>> rows = jdbc.queryForList(sql);
            return Map.of("sql", sql, "rows", rows, "rowCount", rows.size());
        } catch (Exception e) {
            return Map.of("error", e.getMessage());
        }
    }
}
