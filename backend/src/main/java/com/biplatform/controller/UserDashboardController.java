package com.biplatform.controller;

import com.biplatform.auth.SessionStore;
import com.biplatform.auth.UserRepo;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import javax.sql.DataSource;
import java.util.*;

/**
 * Dashboards stored in the database (so the admin can see everyone's).
 * - view users: can list/read
 * - edit users: can also create/update/delete their OWN
 * - admin: sees ALL dashboards and can edit/delete any
 */
@RestController
@RequestMapping("/api/dashboards")
public class UserDashboardController {

    private final JdbcTemplate jdbc;
    private final UserRepo users;
    private final SessionStore sessions;
    private final ObjectMapper json = new ObjectMapper();

    public UserDashboardController(DataSource ds, UserRepo users, SessionStore sessions) {
        this.jdbc = new JdbcTemplate(ds);
        this.users = users;
        this.sessions = sessions;
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS app_dashboards (
              id         SERIAL PRIMARY KEY,
              owner      TEXT NOT NULL,
              name       TEXT NOT NULL,
              charts     TEXT NOT NULL,
              created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """);
    }

    private UserRepo.UserInfo current(String auth) {
        return users.find(sessions.userFor(auth));
    }

    private Map<String, Object> row(Map<String, Object> r) {
        Object charts;
        try { charts = json.readValue((String) r.get("charts"), Object.class); }
        catch (Exception e) { charts = List.of(); }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", r.get("id"));
        out.put("owner", r.get("owner"));
        out.put("name", r.get("name"));
        out.put("charts", charts);
        out.put("createdAt", r.get("created_at"));
        return out;
    }

    /** List dashboards — admin sees all, others see only their own. */
    @GetMapping
    public Object list(@RequestHeader(value = "Authorization", required = false) String auth) {
        UserRepo.UserInfo me = current(auth);
        if (me == null) return Map.of("error", "Not logged in.");
        List<Map<String, Object>> rows = me.isAdmin()
            ? jdbc.queryForList("SELECT * FROM app_dashboards ORDER BY created_at DESC")
            : jdbc.queryForList("SELECT * FROM app_dashboards WHERE lower(owner)=lower(?) ORDER BY created_at DESC", me.username());
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) out.add(row(r));
        return Map.of("dashboards", out, "role", me.role(), "permission", me.permission());
    }

    @PostMapping
    public Map<String, Object> create(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @RequestBody Map<String, Object> body) {
        UserRepo.UserInfo me = current(auth);
        if (me == null) return Map.of("error", "Not logged in.");
        // Any logged-in user may create/save a dashboard.
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        if (name.isEmpty()) return Map.of("error", "Dashboard name is required.");
        String charts = writeCharts(body.get("charts"));
        Integer id = jdbc.queryForObject(
            "INSERT INTO app_dashboards (owner, name, charts) VALUES (?, ?, ?) RETURNING id",
            Integer.class, me.username(), name, charts);
        return Map.of("ok", true, "id", id);
    }

    @PutMapping("/{id}")
    public Map<String, Object> update(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @PathVariable int id, @RequestBody Map<String, Object> body) {
        UserRepo.UserInfo me = current(auth);
        if (me == null) return Map.of("error", "Not logged in.");
        if (!me.canEdit()) return Map.of("error", "You don't have permission to edit.");
        String owner = ownerOf(id);
        if (owner == null) return Map.of("error", "Dashboard not found.");
        if (!me.isAdmin() && !owner.equalsIgnoreCase(me.username()))
            return Map.of("error", "You can only edit your own dashboards.");
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        String charts = writeCharts(body.get("charts"));
        jdbc.update("UPDATE app_dashboards SET name=?, charts=? WHERE id=?", name, charts, id);
        return Map.of("ok", true);
    }

    /** Clear all dashboards — admin clears EVERYONE's; a normal user clears only their OWN. */
    @DeleteMapping
    public Map<String, Object> clearAll(@RequestHeader(value = "Authorization", required = false) String auth) {
        UserRepo.UserInfo me = current(auth);
        if (me == null) return Map.of("error", "Not logged in.");
        int removed = me.isAdmin()
            ? jdbc.update("DELETE FROM app_dashboards")
            : jdbc.update("DELETE FROM app_dashboards WHERE lower(owner)=lower(?)", me.username());
        return Map.of("ok", true, "removed", removed);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @PathVariable int id) {
        UserRepo.UserInfo me = current(auth);
        if (me == null) return Map.of("error", "Not logged in.");
        String owner = ownerOf(id);
        if (owner == null) return Map.of("error", "Dashboard not found.");
        // Admin can delete any; a user can delete their OWN (they created it).
        if (!me.isAdmin() && !owner.equalsIgnoreCase(me.username()))
            return Map.of("error", "You can only delete your own dashboards.");
        jdbc.update("DELETE FROM app_dashboards WHERE id=?", id);
        return Map.of("ok", true);
    }

    private String ownerOf(int id) {
        List<String> o = jdbc.queryForList("SELECT owner FROM app_dashboards WHERE id=?", String.class, id);
        return o.isEmpty() ? null : o.get(0);
    }

    private String writeCharts(Object charts) {
        try { return json.writeValueAsString(charts == null ? List.of() : charts); }
        catch (Exception e) { return "[]"; }
    }
}
