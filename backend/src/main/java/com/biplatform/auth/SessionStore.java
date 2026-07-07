package com.biplatform.auth;

import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory bearer-token → username map, shared across controllers so any endpoint
 * can identify the logged-in user from the Authorization header.
 * (For production you'd use signed JWTs / a sessions table; fine for this app.)
 */
@Component
public class SessionStore {

    private final ConcurrentHashMap<String, String> tokens = new ConcurrentHashMap<>();

    public String issue(String username) {
        String token = UUID.randomUUID().toString().replace("-", "");
        tokens.put(token, username);
        return token;
    }

    /** Username for a raw token or an "Authorization: Bearer xxx" header value, or null. */
    public String userFor(String authHeaderOrToken) {
        if (authHeaderOrToken == null) return null;
        String token = authHeaderOrToken.startsWith("Bearer ") ? authHeaderOrToken.substring(7) : authHeaderOrToken;
        return tokens.get(token);
    }

    public void remove(String authHeaderOrToken) {
        if (authHeaderOrToken == null) return;
        String token = authHeaderOrToken.startsWith("Bearer ") ? authHeaderOrToken.substring(7) : authHeaderOrToken;
        tokens.remove(token);
    }
}
