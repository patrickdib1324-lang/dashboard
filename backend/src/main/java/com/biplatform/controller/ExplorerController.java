package com.biplatform.controller;

import com.biplatform.service.DataSourceManager;
import com.biplatform.service.DataSourceManager.Conn;
import com.biplatform.service.DbType;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Explorer over a USER-SUPPLIED database connection. Every request carries the
 * connection (host/port/user/password) plus what to do. All identifiers are
 * validated against the live catalog and only SELECTs are ever built/run.
 */
@RestController
@RequestMapping("/api/explorer")
public class ExplorerController {

    private final DataSourceManager dsm;

    private static final Set<String> AGGS = Set.of("count", "sum", "avg", "min", "max");
    private static final Set<String> GRAINS = Set.of("raw", "day", "week", "month");
    private static final Set<String> HAVING_OPS = Set.of(">", ">=", "<", "<=", "=", "!=", "<>");
    private static final Pattern FORBIDDEN = Pattern.compile(
        "\\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|merge|call|do|vacuum)\\b",
        Pattern.CASE_INSENSITIVE);

    public ExplorerController(DataSourceManager dsm) {
        this.dsm = dsm;
    }

    /** One request shape for everything — connection fields + whatever the action needs. */
    public record Req(String type, String host, String port, String user, String password,
                      String db, String table, String sql,
                      String dimension, String grain, String aggregation, String measure,
                      String timeColumn, Integer days, Integer limit, String havingOp, Double havingValue) {
        Conn conn() { return new Conn(type, host, port, user, password); }
    }

    /** Test the connection + list databases on the server. */
    @PostMapping("/databases")
    public Object databases(@RequestBody Req r) {
        Conn c = r.conn();
        if (!c.valid()) return Map.of("error", "Invalid host or port.");
        try {
            return Map.of("databases", dsm.listDatabases(c));
        } catch (Exception e) {
            return Map.of("error", "Could not connect: " + rootMessage(e));
        }
    }

    @PostMapping("/tables")
    public Object tables(@RequestBody Req r) {
        Conn c = r.conn();
        if (!c.valid()) return Map.of("error", "Invalid host or port.");
        try {
            if (!dsm.isValidDatabase(c, r.db())) return Map.of("error", "Unknown database.");
            return Map.of("db", r.db(), "tables", dsm.tablesOf(c, r.db()));
        } catch (Exception e) {
            return Map.of("error", rootMessage(e));
        }
    }

    @PostMapping("/columns")
    public Object columns(@RequestBody Req r) {
        Conn c = r.conn();
        if (!c.valid()) return Map.of("error", "Invalid host or port.");
        try {
            if (!dsm.isValidDatabase(c, r.db())) return Map.of("error", "Unknown database.");
            Map<String, String> cols = dsm.columnsOf(c, r.db(), r.table());
            if (cols.isEmpty()) return Map.of("error", "Unknown table, or it has no columns.");
            List<Map<String, String>> fields = new ArrayList<>();
            cols.forEach((name, role) -> fields.add(Map.of("name", name, "role", role)));
            return Map.of("db", r.db(), "table", r.table(), "fields", fields);
        } catch (Exception e) {
            return Map.of("error", rootMessage(e));
        }
    }

    /** Build + run one read-only aggregation. Returns {label, value} rows. */
    @PostMapping("/build")
    public Map<String, Object> build(@RequestBody Req r) {
        Conn c = r.conn();
        try {
            if (!c.valid() || !dsm.isValidDatabase(c, r.db())) return Map.of("error", "Unknown database or bad connection.");
            DbType t = c.db();
            Map<String, String> cols = dsm.columnsOf(c, r.db(), r.table());
            if (cols.isEmpty()) return Map.of("error", "Unknown table.");

            if (r.dimension() == null || !cols.containsKey(r.dimension()))
                return Map.of("error", "Pick a valid grouping field.");
            boolean dimIsTime = "time".equals(cols.get(r.dimension()));
            String grain = (r.grain() == null || !GRAINS.contains(r.grain())) ? "raw" : r.grain();
            String dimExpr = (dimIsTime && !grain.equals("raw"))
                ? t.dateGrain(t.q(r.dimension()), grain)
                : t.q(r.dimension());

            String agg = (r.aggregation() == null) ? "count" : r.aggregation().toLowerCase();
            if (!AGGS.contains(agg)) return Map.of("error", "Invalid aggregation.");
            String measExpr;
            if (agg.equals("count")) {
                measExpr = "COUNT(*)";
            } else {
                if (r.measure() == null || !cols.containsKey(r.measure()) || !"measure".equals(cols.get(r.measure())))
                    return Map.of("error", "Pick a numeric field to " + agg + ".");
                String m = t.q(r.measure());
                measExpr = agg.equals("avg") ? t.avg2(m) : agg.toUpperCase() + "(" + m + ")";
            }

            String where = "";
            if (r.days() != null && r.days() > 0 && r.timeColumn() != null
                    && "time".equals(cols.get(r.timeColumn()))) {
                where = " WHERE " + t.lastDays(t.q(r.timeColumn()), (int) (long) r.days());
            }

            String having = "";
            if (r.havingOp() != null && !r.havingOp().isBlank() && r.havingValue() != null) {
                if (!HAVING_OPS.contains(r.havingOp())) return Map.of("error", "Invalid having operator.");
                having = " HAVING " + measExpr + " " + r.havingOp() + " " + r.havingValue();
            }

            int limit = (r.limit() == null) ? 50 : Math.max(1, Math.min(500, r.limit()));
            // group by the expression (portable); order by the SELECT alias; dialect row-limit after ORDER BY
            String sql = "SELECT " + dimExpr + " AS label, " + measExpr + " AS value FROM " + t.q(r.table())
                       + where + " GROUP BY " + dimExpr + having
                       + " ORDER BY " + (dimIsTime ? "label ASC" : "value DESC")
                       + t.limitAfterOrderBy(limit);

            List<Map<String, Object>> rows = dsm.forDatabase(c, r.db()).queryForList(sql);
            return Map.of("sql", sql, "rows", rows, "rowCount", rows.size());
        } catch (Exception e) {
            return Map.of("error", rootMessage(e));
        }
    }

    /** Run a read-only SELECT typed by the user against the chosen database. */
    @PostMapping("/query")
    public Map<String, Object> query(@RequestBody Req r) {
        Conn c = r.conn();
        if (!c.valid()) return Map.of("error", "Invalid host or port.");
        try { if (!dsm.isValidDatabase(c, r.db())) return Map.of("error", "Unknown database."); }
        catch (Exception e) { return Map.of("error", rootMessage(e)); }
        String sql = r.sql() == null ? "" : r.sql().trim();
        if (sql.endsWith(";")) sql = sql.substring(0, sql.length() - 1).trim();
        if (sql.isEmpty()) return Map.of("error", "Query is empty.");
        if (sql.contains(";")) return Map.of("error", "Only a single statement is allowed (no ';').");
        String lower = sql.toLowerCase();
        if (!(lower.startsWith("select") || lower.startsWith("with")))
            return Map.of("error", "Only SELECT queries are allowed.");
        if (FORBIDDEN.matcher(sql).find())
            return Map.of("error", "This query contains a forbidden keyword. Read-only SELECT only.");
        try {
            List<Map<String, Object>> rows = dsm.forDatabase(c, r.db()).queryForList(sql);
            List<String> columns = rows.isEmpty() ? List.of() : List.copyOf(rows.get(0).keySet());
            return Map.of("columns", columns, "rows", rows, "rowCount", rows.size());
        } catch (Exception e) {
            return Map.of("error", rootMessage(e));
        }
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null) t = t.getCause();
        return t.getMessage() == null ? e.toString() : t.getMessage();
    }
}
