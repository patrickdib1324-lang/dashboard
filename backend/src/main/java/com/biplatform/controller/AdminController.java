package com.biplatform.controller;

import com.biplatform.auth.SessionStore;
import com.biplatform.auth.UserRepo;
import com.biplatform.service.MailService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin-only user management: list users and set each user's role/permission.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final UserRepo users;
    private final SessionStore sessions;
    private final MailService mail;

    public AdminController(UserRepo users, SessionStore sessions, MailService mail) {
        this.users = users;
        this.sessions = sessions;
        this.mail = mail;
    }

    private UserRepo.UserInfo requireAdmin(String auth) {
        UserRepo.UserInfo me = users.find(sessions.userFor(auth));
        return (me != null && me.isAdmin()) ? me : null;
    }

    @GetMapping("/users")
    public Object listUsers(@RequestHeader(value = "Authorization", required = false) String auth) {
        if (requireAdmin(auth) == null) return Map.of("error", "Admins only.");
        return Map.of("users", users.listUsers());
    }

    public record AccessChange(String role, String permission) {}

    @PutMapping("/users/{username}")
    public Map<String, Object> setAccess(@RequestHeader(value = "Authorization", required = false) String auth,
                                         @PathVariable String username, @RequestBody AccessChange body) {
        if (requireAdmin(auth) == null) return Map.of("error", "Admins only.");
        users.setAccess(username, body.role(), body.permission());
        return Map.of("ok", true);
    }

    public record StatusChange(String status) {}

    /** Admin approves or rejects a pending account, and emails the user the result. */
    @PutMapping("/users/{username}/status")
    public Map<String, Object> setStatus(@RequestHeader(value = "Authorization", required = false) String auth,
                                         @PathVariable String username, @RequestBody StatusChange body) {
        if (requireAdmin(auth) == null) return Map.of("error", "Admins only.");
        String status = body.status();
        if (!"approved".equals(status) && !"rejected".equals(status))
            return Map.of("error", "status must be 'approved' or 'rejected'.");
        users.setStatus(username, status);

        String email = users.emailOf(username);
        if ("approved".equals(status))
            mail.send(email, "BI Platform — your account is approved ✅",
                "Hi " + username + ",\n\nGood news — your BI Platform account has been approved. You can now log in and start using it.\n\n— BI Platform");
        else
            mail.send(email, "BI Platform — account request not approved",
                "Hi " + username + ",\n\nWe're sorry, but your BI Platform account request was not approved.\n"
                + "If you think this is a mistake, please contact the administrator.\n\n— BI Platform");

        return Map.of("ok", true);
    }

    /** Convenience: quick list of usernames (used nowhere sensitive). */
    @GetMapping("/usernames")
    public List<Map<String, Object>> usernames(@RequestHeader(value = "Authorization", required = false) String auth) {
        if (requireAdmin(auth) == null) return List.of();
        return users.listUsers();
    }
}
