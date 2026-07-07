package com.biplatform.auth;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.util.List;
import java.util.Map;

/**
 * Owns the app_users table: accounts, roles (admin/user) and permission (view/edit).
 * Seeds a single admin account on startup.
 */
@Component
public class UserRepo {

    private final JdbcTemplate jdbc;

    @Value("${ADMIN_USERNAME:admin}") private String adminUser;
    @Value("${ADMIN_PASSWORD:admin123}") private String adminPass;

    public record UserInfo(String username, String role, String permission) {
        public boolean isAdmin() { return "admin".equals(role); }
        public boolean canEdit() { return isAdmin() || "edit".equals(permission); }
    }

    public UserRepo(DataSource ds) {
        this.jdbc = new JdbcTemplate(ds);
    }

    /** Runs AFTER @Value fields are injected (constructor is too early for them). */
    @PostConstruct
    void init() {
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS app_users (
              id            SERIAL PRIMARY KEY,
              username      TEXT UNIQUE NOT NULL,
              password_hash TEXT NOT NULL,
              role          TEXT NOT NULL DEFAULT 'user',
              permission    TEXT NOT NULL DEFAULT 'view',
              created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """);
        // in case the table pre-existed without the new columns
        jdbc.execute("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'");
        jdbc.execute("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS permission TEXT NOT NULL DEFAULT 'view'");
        jdbc.execute("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS email TEXT");
        // default 'approved' so any EXISTING accounts stay usable; new signups are set 'pending' explicitly
        jdbc.execute("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved'");
        // seed the admin account (idempotent)
        Integer exists = jdbc.queryForObject(
            "SELECT count(*) FROM app_users WHERE lower(username) = lower(?)", Integer.class, adminUser);
        if (exists == null || exists == 0) {
            jdbc.update("INSERT INTO app_users (username, password_hash, role, permission, status) VALUES (?, ?, 'admin', 'edit', 'approved')",
                adminUser, PasswordUtil.hash(adminPass));
        } else {
            // make sure the configured admin username always has admin role AND is approved
            jdbc.update("UPDATE app_users SET role='admin', permission='edit', status='approved' WHERE lower(username)=lower(?)", adminUser);
        }
    }

    public UserInfo find(String username) {
        if (username == null) return null;
        try {
            return jdbc.queryForObject(
                "SELECT username, role, permission FROM app_users WHERE lower(username)=lower(?)",
                (rs, i) -> new UserInfo(rs.getString("username"), rs.getString("role"), rs.getString("permission")),
                username);
        } catch (EmptyResultDataAccessException e) {
            return null;
        }
    }

    public boolean exists(String username) {
        Integer n = jdbc.queryForObject(
            "SELECT count(*) FROM app_users WHERE lower(username)=lower(?)", Integer.class, username);
        return n != null && n > 0;
    }

    /** Creates a normal user (role=user, permission=view) in PENDING status awaiting admin approval. */
    public String create(String username, String email, String plainPassword) {
        jdbc.update("INSERT INTO app_users (username, email, password_hash, status) VALUES (?, ?, ?, 'pending')",
            username, email, PasswordUtil.hash(plainPassword));
        return username;
    }

    /** Account status: 'pending' | 'approved' | 'rejected' (null if the user doesn't exist). */
    public String statusOf(String username) {
        try {
            return jdbc.queryForObject("SELECT status FROM app_users WHERE lower(username)=lower(?)", String.class, username);
        } catch (EmptyResultDataAccessException e) { return null; }
    }

    /** The user's email (null/empty if none on file). */
    public String emailOf(String username) {
        try {
            return jdbc.queryForObject("SELECT email FROM app_users WHERE lower(username)=lower(?)", String.class, username);
        } catch (EmptyResultDataAccessException e) { return null; }
    }

    /** Admin approves/rejects an account (never touches the seeded admin). */
    public void setStatus(String username, String status) {
        String s = switch (status == null ? "" : status) {
            case "approved", "rejected", "pending" -> status;
            default -> "pending";
        };
        jdbc.update("UPDATE app_users SET status=? WHERE lower(username)=lower(?) AND lower(username)<>lower(?)",
            s, username, adminUser);
    }

    /** Returns UserInfo if the password matches, else null. */
    public UserInfo verify(String username, String plainPassword) {
        try {
            String hash = jdbc.queryForObject(
                "SELECT password_hash FROM app_users WHERE lower(username)=lower(?)", String.class, username);
            if (hash != null && PasswordUtil.verify(plainPassword, hash)) return find(username);
        } catch (EmptyResultDataAccessException ignored) { }
        return null;
    }

    public List<Map<String, Object>> listUsers() {
        return jdbc.queryForList(
            "SELECT username, email, role, permission, status, created_at FROM app_users " +
            "ORDER BY (status='pending') DESC, role DESC, username");
    }

    /** Admin sets a user's access. Won't demote the seeded admin account. */
    public void setAccess(String username, String role, String permission) {
        String r = "admin".equals(role) ? "admin" : "user";
        String p = "edit".equals(permission) ? "edit" : "view";
        jdbc.update("UPDATE app_users SET role=?, permission=? WHERE lower(username)=lower(?) AND lower(username)<>lower(?)",
            r, p, username, adminUser);
    }
}
