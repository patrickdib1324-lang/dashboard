package com.biplatform.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import javax.sql.DataSource;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Runs an ad-hoc SQL query typed by the user in the website and returns the rows.
 * SAFETY: read-only only. We reject anything that isn't a single SELECT/WITH,
 * block data-changing keywords, and cap runtime with a query timeout.
 * (For a multi-user product you'd also use a DB role that only has SELECT grants.)
 */
@RestController
@RequestMapping("/api")
public class QueryController {

    private final JdbcTemplate jdbc;

    // word-boundary match of dangerous keywords
    private static final Pattern FORBIDDEN = Pattern.compile(
        "\\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|merge|call|do|vacuum)\\b",
        Pattern.CASE_INSENSITIVE);

    public QueryController(DataSource ds) {
        this.jdbc = new JdbcTemplate(ds);
        this.jdbc.setQueryTimeout(10); // seconds — stops runaway queries
        this.jdbc.setMaxRows(1000);    // never return more than 1000 rows to the UI
    }

    public record QueryRequest(String sql) {}

    @PostMapping("/query")
    public Map<String, Object> runQuery(@RequestBody QueryRequest req) {
        String sql = req.sql() == null ? "" : req.sql().trim();

        // strip a single trailing semicolon, then validate
        if (sql.endsWith(";")) sql = sql.substring(0, sql.length() - 1).trim();

        if (sql.isEmpty())
            return Map.of("error", "Query is empty.");
        if (sql.contains(";"))
            return Map.of("error", "Only a single statement is allowed (no ';').");
        String lower = sql.toLowerCase();
        if (!(lower.startsWith("select") || lower.startsWith("with")))
            return Map.of("error", "Only SELECT queries are allowed.");
        if (FORBIDDEN.matcher(sql).find())
            return Map.of("error", "This query contains a forbidden keyword. Read-only SELECT only.");

        try {
            List<Map<String, Object>> rows = jdbc.queryForList(sql);
            List<String> columns = rows.isEmpty() ? List.of() : List.copyOf(rows.get(0).keySet());
            return Map.of("columns", columns, "rows", rows, "rowCount", rows.size());
        } catch (Exception e) {
            return Map.of("error", e.getMessage());
        }
    }
}
