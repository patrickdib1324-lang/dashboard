package com.biplatform.service;

/**
 * Everything that differs between database engines lives here: driver, JDBC URL,
 * default port, how to list databases, how to quote identifiers, and the date/limit
 * SQL the visual Builder needs. Supported: PostgreSQL, MySQL, MariaDB, SQL Server.
 */
public enum DbType {
    POSTGRES, MYSQL, MARIADB, SQLSERVER;

    public static DbType of(String s) {
        if (s == null) return POSTGRES;
        return switch (s.trim().toLowerCase()) {
            case "mysql" -> MYSQL;
            case "mariadb" -> MARIADB;
            case "sqlserver", "mssql", "sql server" -> SQLSERVER;
            default -> POSTGRES;
        };
    }

    public String driver() {
        return switch (this) {
            case POSTGRES  -> "org.postgresql.Driver";
            case MYSQL     -> "com.mysql.cj.jdbc.Driver";
            case MARIADB   -> "org.mariadb.jdbc.Driver";
            case SQLSERVER -> "com.microsoft.sqlserver.jdbc.SQLServerDriver";
        };
    }

    public String defaultPort() {
        return switch (this) {
            case POSTGRES        -> "5432";
            case MYSQL, MARIADB  -> "3306";
            case SQLSERVER       -> "1433";
        };
    }

    /** Catalog to connect to just to LIST databases (before the user has picked one). */
    public String adminCatalog() {
        return switch (this) {
            case POSTGRES  -> "postgres";
            case SQLSERVER -> "master";
            case MYSQL, MARIADB -> ""; // connect with no specific database
        };
    }

    public String url(String host, String port, String db) {
        String d = db == null ? "" : db;
        return switch (this) {
            case POSTGRES  -> "jdbc:postgresql://" + host + ":" + port + "/" + d;
            case MYSQL     -> "jdbc:mysql://" + host + ":" + port + "/" + d
                              + "?useSSL=false&allowPublicKeyRetrieval=true&connectTimeout=8000";
            case MARIADB   -> "jdbc:mariadb://" + host + ":" + port + "/" + d + "?connectTimeout=8000";
            case SQLSERVER -> "jdbc:sqlserver://" + host + ":" + port
                              + ";databaseName=" + d + ";encrypt=false;trustServerCertificate=true;loginTimeout=8";
        };
    }

    public String listDatabasesSql() {
        return switch (this) {
            case POSTGRES  -> "SELECT datname AS name FROM pg_database WHERE datistemplate=false "
                              + "AND datname NOT IN ('postgres','template0','template1') ORDER BY datname";
            case MYSQL, MARIADB -> "SELECT schema_name AS name FROM information_schema.schemata "
                              + "WHERE schema_name NOT IN ('information_schema','mysql','performance_schema','sys') ORDER BY schema_name";
            case SQLSERVER -> "SELECT name FROM sys.databases WHERE name NOT IN ('master','tempdb','model','msdb') ORDER BY name";
        };
    }

    /** information_schema predicate limiting to the connected database's user tables. */
    public String schemaPredicate() {
        return switch (this) {
            case POSTGRES       -> "table_schema='public'";
            case MYSQL, MARIADB -> "table_schema=DATABASE()";
            case SQLSERVER      -> "table_schema='dbo'";
        };
    }

    /** Quote an identifier for this dialect (after stripping any existing quote chars). */
    public String q(String id) {
        String safe = id.replace("\"", "").replace("`", "").replace("[", "").replace("]", "");
        return switch (this) {
            case POSTGRES       -> "\"" + safe + "\"";
            case MYSQL, MARIADB -> "`" + safe + "`";
            case SQLSERVER      -> "[" + safe + "]";
        };
    }

    /** Group a time column by day/week/month (grain != "raw"). colExpr is already quoted. */
    public String dateGrain(String colExpr, String grain) {
        return switch (this) {
            case POSTGRES -> grain.equals("month")
                ? "to_char(date_trunc('month'," + colExpr + "),'YYYY-MM')"
                : "date_trunc('" + grain + "'," + colExpr + ")::date";
            case MYSQL, MARIADB -> switch (grain) {
                case "month" -> "DATE_FORMAT(" + colExpr + ",'%Y-%m')";
                case "week"  -> "DATE(DATE_SUB(" + colExpr + ", INTERVAL WEEKDAY(" + colExpr + ") DAY))";
                default       -> "DATE(" + colExpr + ")";
            };
            case SQLSERVER -> switch (grain) {
                case "month" -> "FORMAT(" + colExpr + ",'yyyy-MM')";
                case "week"  -> "CONVERT(date, DATEADD(day, -(DATEPART(weekday," + colExpr + ")-1), " + colExpr + "))";
                default       -> "CONVERT(date," + colExpr + ")";
            };
        };
    }

    /** WHERE fragment: column within the last N days. colExpr is already quoted. */
    public String lastDays(String colExpr, int days) {
        return switch (this) {
            case POSTGRES       -> colExpr + " >= now() - (" + days + " || ' days')::interval";
            case MYSQL, MARIADB -> colExpr + " >= NOW() - INTERVAL " + days + " DAY";
            case SQLSERVER      -> colExpr + " >= DATEADD(day, -" + days + ", GETDATE())";
        };
    }

    /** AVG(...) rounded to 2 decimals. */
    public String avg2(String colExpr) {
        return switch (this) {
            case POSTGRES              -> "ROUND(AVG(" + colExpr + ")::numeric, 2)";
            case MYSQL, MARIADB, SQLSERVER -> "ROUND(AVG(" + colExpr + "), 2)";
        };
    }

    /** Row-limit clause placed AFTER ORDER BY (works with the Builder's queries). */
    public String limitAfterOrderBy(int n) {
        return switch (this) {
            case POSTGRES, MYSQL, MARIADB -> " LIMIT " + n;
            case SQLSERVER                -> " OFFSET 0 ROWS FETCH NEXT " + n + " ROWS ONLY";
        };
    }
}
