package com.biplatform.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Connects to ANY database the caller supplies (type + host/port/user/password),
 * so each user can point the app at their own database. Supports PostgreSQL, MySQL,
 * MariaDB and SQL Server (see {@link DbType}). Connections are cached and capped
 * (timeout + max rows). Only databases the backend can REACH over the network work.
 */
@Service
public class DataSourceManager {

    private final Map<String, JdbcTemplate> cache = new ConcurrentHashMap<>();

    // basic validation so host/port/db can't smuggle anything into the JDBC URL
    private static final Pattern HOST_OK = Pattern.compile("^[A-Za-z0-9_.\\-]{1,255}$");
    private static final Pattern PORT_OK = Pattern.compile("^[0-9]{1,5}$");
    private static final Pattern DB_OK   = Pattern.compile("^[A-Za-z0-9_.\\- ]{1,128}$");

    // Type detection by SUBSTRING so it works across engines (int/bigint, decimal/double, datetime/timestamp…)
    private static boolean isNumeric(String dt) {
        String t = dt.toLowerCase();
        return t.contains("int") || t.contains("numeric") || t.contains("decimal")
            || t.contains("double") || t.contains("real") || t.contains("float") || t.contains("money");
    }
    private static boolean isTime(String dt) {
        String t = dt.toLowerCase();
        return t.contains("date") || t.contains("time"); // date, datetime, timestamp, time
    }

    /** A user-supplied connection to a database server. */
    public record Conn(String type, String host, String port, String user, String password) {
        public DbType db() { return DbType.of(type); }
        public String hostOr() { return (host == null || host.isBlank()) ? "localhost" : host.trim(); }
        public String portOr() { return (port == null || port.isBlank()) ? db().defaultPort() : port.trim(); }
        public String userOr() { return (user == null || user.isBlank()) ? "postgres" : user.trim(); }
        public boolean valid() { return HOST_OK.matcher(hostOr()).matches() && PORT_OK.matcher(portOr()).matches(); }
        // password + type included so a wrong password/type never reuses a cached good connection
        String key(String database) {
            return db() + "|" + hostOr() + ":" + portOr() + "/" + database + "@" + userOr() + " " + (password == null ? "" : password);
        }
    }

    private JdbcTemplate jdbc(Conn c, String database) {
        return cache.computeIfAbsent(c.key(database), k -> build(c, database));
    }

    private JdbcTemplate build(Conn c, String database) {
        DbType t = c.db();
        DriverManagerDataSource ds = new DriverManagerDataSource();
        ds.setDriverClassName(t.driver());
        ds.setUrl(t.url(c.hostOr(), c.portOr(), database));
        ds.setUsername(c.userOr());
        ds.setPassword(c.password() == null ? "" : c.password());
        JdbcTemplate jt = new JdbcTemplate(ds);
        jt.setQueryTimeout(15);
        jt.setMaxRows(5000);
        return jt;
    }

    /** Test the connection + list databases on that server (used by the Connect screen). */
    public List<String> listDatabases(Conn c) {
        return jdbc(c, c.db().adminCatalog()).queryForList(c.db().listDatabasesSql(), String.class);
    }

    /** Cheap safety check: the db name is well-formed (prevents URL injection). */
    public boolean isValidDatabase(Conn c, String db) {
        return db != null && !db.isBlank() && DB_OK.matcher(db).matches();
    }

    /** A capped JdbcTemplate connected to one database of the user's server. */
    public JdbcTemplate forDatabase(Conn c, String db) {
        return jdbc(c, db);
    }

    /** List the user tables/views in the chosen database. */
    public List<Map<String, Object>> tablesOf(Conn c, String db) {
        return forDatabase(c, db).queryForList(
            "SELECT table_name AS name, table_type AS type FROM information_schema.tables " +
            "WHERE " + c.db().schemaPredicate() + " ORDER BY table_type DESC, table_name");
    }

    /** Column name -> role ("time" | "measure" | "dimension") for one table/view. */
    public Map<String, String> columnsOf(Conn c, String db, String table) {
        List<Map<String, Object>> cols = forDatabase(c, db).queryForList(
            "SELECT column_name, data_type FROM information_schema.columns " +
            "WHERE " + c.db().schemaPredicate() + " AND table_name = ? ORDER BY ordinal_position", table);
        Map<String, String> roles = new LinkedHashMap<>();
        for (Map<String, Object> col : cols) {
            String name = (String) col.get("column_name");
            String dt = String.valueOf(col.get("data_type"));
            roles.put(name, isTime(dt) ? "time" : isNumeric(dt) ? "measure" : "dimension");
        }
        return roles;
    }
}
