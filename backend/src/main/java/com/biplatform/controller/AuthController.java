package com.biplatform.controller;

import com.biplatform.auth.SessionStore;
import com.biplatform.auth.UserRepo;
import com.biplatform.service.MailService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Username/password auth with roles. Login/signup return a bearer token plus the
 * user's role (admin/user) and permission (view/edit) so the frontend can adapt.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepo users;
    private final SessionStore sessions;
    private final MailService mail;

    public AuthController(UserRepo users, SessionStore sessions, MailService mail) {
        this.users = users;
        this.sessions = sessions;
        this.mail = mail;
    }

    public record Credentials(String username, String password, String email) {}

    @PostMapping("/signup")
    public Map<String, Object> signup(@RequestBody Credentials c) {
        String user = c.username() == null ? "" : c.username().trim();
        String pass = c.password() == null ? "" : c.password();
        String email = c.email() == null ? "" : c.email().trim();
        if (user.length() < 3) return Map.of("error", "Username must be at least 3 characters.");
        if (pass.length() < 4) return Map.of("error", "Password must be at least 4 characters.");
        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) return Map.of("error", "Please enter a valid email address.");
        if (users.exists(user)) return Map.of("error", "That username is already taken.");
        users.create(user, email, pass);

        // tell the new user their account is pending
        mail.send(email, "BI Platform — account created, pending approval",
            "Hi " + user + ",\n\nYour BI Platform account was created and is now waiting for an administrator to approve it.\n"
            + "You'll receive another email once it has been approved, and then you can log in.\n\n— BI Platform");
        // tell the admin there is something to approve
        if (!mail.adminEmail().isBlank())
            mail.send(mail.adminEmail(), "BI Platform — new signup awaiting approval",
                "A new account is waiting for your approval:\n\nUsername: " + user + "\nEmail: " + email
                + "\n\nOpen the Admin page to approve or reject it.");

        return Map.of("pending", true, "message",
            "Account created! It is waiting for admin approval. You'll get an email at " + email + " once it's approved.");
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Credentials c) {
        String user = c.username() == null ? "" : c.username().trim();
        String pass = c.password() == null ? "" : c.password();
        UserRepo.UserInfo info = users.verify(user, pass);
        if (info == null) return Map.of("error", "Wrong username or password.");
        String status = users.statusOf(info.username());
        if ("pending".equals(status)) return Map.of("error", "Your account is still waiting for admin approval.");
        if ("rejected".equals(status)) return Map.of("error", "Your account request was not approved. Please contact the admin.");
        return tokenResponse(info);
    }

    @GetMapping("/me")
    public Map<String, Object> me(@RequestHeader(value = "Authorization", required = false) String auth) {
        String username = sessions.userFor(auth);
        UserRepo.UserInfo info = username == null ? null : users.find(username);
        if (info == null) return Map.of("error", "Not logged in.");
        return Map.of("username", info.username(), "role", info.role(), "permission", info.permission());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(@RequestHeader(value = "Authorization", required = false) String auth) {
        sessions.remove(auth);
        return Map.of("ok", true);
    }

    private Map<String, Object> tokenResponse(UserRepo.UserInfo info) {
        String token = sessions.issue(info.username());
        return Map.of("token", token, "username", info.username(),
                      "role", info.role(), "permission", info.permission());
    }
}
