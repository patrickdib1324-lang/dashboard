package com.biplatform.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends notification emails (account created / approved / rejected).
 * Sending is disabled unless app.mail.enabled=true AND a sender account is set —
 * so the app runs fine with no email configured. A send failure is logged, never
 * thrown, so signup/approval never break because of a mail problem.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender mailSender;
    private final boolean enabled;
    private final String from;
    private final String adminEmail;

    public MailService(JavaMailSender mailSender,
                       @Value("${app.mail.enabled:false}") boolean enabled,
                       @Value("${app.mail.from:}") String from,
                       @Value("${app.mail.admin:}") String adminEmail) {
        this.mailSender = mailSender;
        this.enabled = enabled;
        this.from = from == null ? "" : from.trim();
        this.adminEmail = adminEmail == null ? "" : adminEmail.trim();
    }

    /** The admin's email (for "new signup pending" notices); may be empty. */
    public String adminEmail() { return adminEmail; }

    public void send(String to, String subject, String body) {
        if (!enabled) { log.info("[mail off] would send to={} subject='{}'", to, subject); return; }
        if (to == null || to.isBlank()) return;
        try {
            SimpleMailMessage m = new SimpleMailMessage();
            if (!from.isBlank()) m.setFrom(from);
            m.setTo(to.trim());
            m.setSubject(subject);
            m.setText(body);
            mailSender.send(m);
            log.info("Sent email to {} — {}", to, subject);
        } catch (Exception e) {
            log.warn("Could not send email to {} ('{}'): {}", to, subject, e.getMessage());
        }
    }
}
