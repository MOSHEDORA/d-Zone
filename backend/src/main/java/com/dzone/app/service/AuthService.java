package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AppUserEntity;
import com.dzone.app.model.PasswordResetTokenEntity;
import com.dzone.app.repository.AppUserRepository;
import com.dzone.app.repository.PasswordResetTokenRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AuthService {

    private final AppUserRepository userRepo;
    private final PasswordResetTokenRepository resetTokenRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthHelper authHelper;
    private final AppProperties properties;
    private final RuntimeSettingsService runtimeSettings;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final SecureRandom secureRandom = new SecureRandom();

    public AuthService(
            AppUserRepository userRepo,
            PasswordResetTokenRepository resetTokenRepo,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthHelper authHelper,
            AppProperties properties,
            RuntimeSettingsService runtimeSettings
    ) {
        this.userRepo = userRepo;
        this.resetTokenRepo = resetTokenRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.authHelper = authHelper;
        this.properties = properties;
        this.runtimeSettings = runtimeSettings;
    }

    public Map<String, Object> register(String emailRaw, String password, String displayNameRaw, String accountModeRaw) {
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        if (!email.contains("@") || email.length() < 3 || email.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        if (password == null || password.length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 6 characters.");
        }
        if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists. Please sign in.");
        }

        String displayName = (displayNameRaw == null || displayNameRaw.isBlank())
                ? email.split("@")[0]
                : displayNameRaw.trim();
        if (displayName.length() > 80) displayName = displayName.substring(0, 80);

        String accountMode = normalizeAccountMode(accountModeRaw);

        AppUserEntity user = new AppUserEntity();
        user.setUid("usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
        user.setEmail(email);
        user.setDisplayName(displayName);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setAccountMode(accountMode);
        user.setEmailVerified(true);
        userRepo.save(user);

        return buildAuthResponse(user);
    }

    public Map<String, Object> login(String emailRaw, String password) {
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        AppUserEntity user = userRepo.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));

        if (user.getPasswordHash() == null || !passwordEncoder.matches(password == null ? "" : password, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        if ("inactive".equalsIgnoreCase(user.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This account has been deactivated by an administrator. Please contact support."
            );
        }

        return buildAuthResponse(user);
    }

    public Map<String, Object> requestPasswordReset(String emailRaw) {
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        if (!email.contains("@") || email.length() < 3 || email.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }

        AppUserEntity user = userRepo.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            if (properties.getAuth().isAllowDevResetCode()) {
                throw new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No account found for " + email + ". Please click Create Account first."
                );
            }
            // Return neutral response to prevent account enumeration in production
            return Map.of(
                    "ok", true,
                    "email", email,
                    "expiresInMinutes", 15,
                    "delivery", "email",
                    "message", "If an account exists for " + email + ", a verification code has been sent."
            );
        }

        // Fail closed before issuing tokens if neither email delivery nor dev mode is enabled
        String apiKey = runtimeSettings.getEffectiveValue("RESEND_API_KEY");
        if ((apiKey == null || apiKey.isBlank()) && !properties.getAuth().isAllowDevResetCode()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Password reset email delivery is not configured yet. Please contact D-Zone support."
            );
        }

        // Invalidate previous active codes for this email
        List<PasswordResetTokenEntity> activeTokens = resetTokenRepo.findByEmailIgnoreCaseAndUsedFalse(email);
        if (!activeTokens.isEmpty()) {
            for (PasswordResetTokenEntity prev : activeTokens) {
                prev.setUsed(true);
            }
            resetTokenRepo.saveAll(activeTokens);
        }

        String code = String.format("%06d", 100000 + secureRandom.nextInt(900000));
        PasswordResetTokenEntity token = new PasswordResetTokenEntity();
        token.setTokenId("prt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
        token.setEmail(user.getEmail());
        token.setCodeHash(passwordEncoder.encode(code));
        token.setExpiresAt(Instant.now().plus(15, ChronoUnit.MINUTES));
        token.setUsed(false);
        token.setAttempts(0);
        resetTokenRepo.save(token);

        boolean sentEmail = trySendResetEmailViaResend(user.getEmail(), user.getDisplayName(), code);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("email", user.getEmail());
        out.put("expiresInMinutes", 15);
        if (sentEmail) {
            out.put("delivery", "email");
            out.put("message", "Verification code sent to " + user.getEmail() + ". Check your inbox.");
        } else if (properties.getAuth().isAllowDevResetCode()) {
            out.put("delivery", "on_screen");
            out.put("verificationCode", code);
            out.put(
                    "message",
                    "DEV MODE: Email delivery is not configured — use this 6-digit verification code to reset your password."
            );
        } else {
            token.setUsed(true);
            resetTokenRepo.save(token);
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Unable to send verification email right now. Please try again later."
            );
        }
        return out;
    }

    public Map<String, Object> resetPassword(String emailRaw, String codeRaw, String newPassword) {
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        String code = codeRaw == null ? "" : codeRaw.trim();
        if (!email.contains("@")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        if (code.length() != 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter the 6-digit verification code.");
        }
        if (newPassword == null || newPassword.length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be at least 6 characters.");
        }

        AppUserEntity user = userRepo.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found."));

        PasswordResetTokenEntity token = resetTokenRepo
                .findFirstByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "No active reset code found. Please request a new reset code."
                ));

        if (Instant.now().isAfter(token.getExpiresAt())) {
            token.setUsed(true);
            resetTokenRepo.save(token);
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Verification code has expired. Please request a new code."
            );
        }

        if (token.getAttempts() >= 5) {
            token.setUsed(true);
            resetTokenRepo.save(token);
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many incorrect attempts. Please request a new verification code."
            );
        }

        if (!passwordEncoder.matches(code, token.getCodeHash())) {
            token.setAttempts(token.getAttempts() + 1);
            resetTokenRepo.save(token);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Incorrect verification code.");
        }

        token.setUsed(true);
        resetTokenRepo.save(token);

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepo.save(user);

        return Map.of(
                "ok", true,
                "email", user.getEmail(),
                "message", "Password reset successfully. Please sign in with your new password."
        );
    }

    private boolean trySendResetEmailViaResend(String toEmail, String displayName, String code) {
        String apiKey = runtimeSettings.getEffectiveValue("RESEND_API_KEY");
        if (apiKey == null || apiKey.isBlank()) {
            return false;
        }
        String fromEmail = runtimeSettings.getEffectiveValue("MAIL_FROM");
        if (fromEmail == null || fromEmail.isBlank()) {
            fromEmail = "D-Zone <onboarding@resend.dev>";
        }
        try {
            String safeName = (displayName == null || displayName.isBlank()) ? "Customer" : displayName;
            Map<String, Object> payload = Map.of(
                    "from", fromEmail,
                    "to", List.of(toEmail),
                    "subject", "D-Zone Password Reset Code: " + code,
                    "text", "Hi " + safeName + ",\n\nYour D-Zone password reset verification code is: " + code + "\nThis code expires in 15 minutes.\n\nIf you did not request this, you can safely ignore this email."
            );
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.resend.com/emails"))
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            return resp.statusCode() >= 200 && resp.statusCode() < 300;
        } catch (Exception ignored) {
            return false;
        }
    }

    public Map<String, Object> googleOrEmailQuickSignIn(String emailRaw, String displayNameRaw) {
        if (!properties.getAuth().isAllowQuickSignin()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Quick email sign-in is disabled for security. Please sign in with your password or Google Sign-In."
            );
        }
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        if (!email.contains("@") || email.length() < 3 || email.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        AppUserEntity user = upsertUserByEmail(email, displayNameRaw);
        return buildAuthResponse(user);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> gmailSignIn(String idToken, String emailRaw, String displayNameRaw) {
        String configuredClientId = properties.getGoogle().getClientId();
        if (configuredClientId == null || configuredClientId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Google OAuth (GOOGLE_CLIENT_ID) is not configured. Please sign in with email and password."
            );
        }
        if (idToken == null || idToken.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Verified Google ID token is required for Gmail sign-in. Please sign in with email and password."
            );
        }

        try {
            String encoded = URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://oauth2.googleapis.com/tokeninfo?id_token=" + encoded))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google ID token.");
            }
            Map<String, Object> claims = mapper.readValue(resp.body(), Map.class);
            String aud = String.valueOf(claims.getOrDefault("aud", ""));
            if (!configuredClientId.trim().equals(aud)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch.");
            }
            String verified = String.valueOf(claims.getOrDefault("email_verified", "false"));
            if (!"true".equalsIgnoreCase(verified)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Gmail address is not verified by Google.");
            }
            String tokenEmail = String.valueOf(claims.getOrDefault("email", "")).trim().toLowerCase();
            String tokenName = String.valueOf(claims.getOrDefault("name", "")).trim();
            if (!tokenEmail.contains("@")) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account email missing.");
            }
            AppUserEntity user = upsertUserByEmail(tokenEmail, tokenName.isBlank() ? displayNameRaw : tokenName);
            return buildAuthResponse(user);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unable to verify Google Sign-In token.");
        }
    }

    private AppUserEntity upsertUserByEmail(String email, String displayNameRaw) {
        return userRepo.findByEmailIgnoreCase(email).map(existing -> {
            if ("inactive".equalsIgnoreCase(existing.getStatus())) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "This account has been deactivated by an administrator. Please contact support."
                );
            }
            if (displayNameRaw != null && !displayNameRaw.isBlank() &&
                    (existing.getDisplayName() == null || existing.getDisplayName().isBlank())) {
                String clean = displayNameRaw.trim();
                existing.setDisplayName(clean.length() > 80 ? clean.substring(0, 80) : clean);
                return userRepo.save(existing);
            }
            return existing;
        }).orElseGet(() -> {
            AppUserEntity created = new AppUserEntity();
            created.setUid("usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
            created.setEmail(email);
            String name = (displayNameRaw == null || displayNameRaw.isBlank()) ? email.split("@")[0] : displayNameRaw.trim();
            created.setDisplayName(name.length() > 80 ? name.substring(0, 80) : name);
            created.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
            created.setAccountMode("buyer");
            created.setEmailVerified(true);
            created.setStatus("active");
            return userRepo.save(created);
        });
    }

    public Map<String, Object> buildAuthResponse(AppUserEntity user) {
        AuthUserPrincipal principal = new AuthUserPrincipal(
                user.getUid(),
                user.getEmail(),
                user.getDisplayName(),
                user.isEmailVerified()
        );
        String token = jwtService.generateToken(principal);
        var access = authHelper.resolveAccess(principal);

        Map<String, Object> userMap = new LinkedHashMap<>();
        userMap.put("uid", user.getUid());
        userMap.put("email", user.getEmail());
        userMap.put("displayName", user.getDisplayName());
        userMap.put("emailVerified", user.isEmailVerified());
        userMap.put("accountMode", user.getAccountMode());
        userMap.put("status", user.getStatus());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("user", userMap);
        out.put("profile", user);
        out.put("isAdmin", access.isAdmin());
        out.put("isEmployee", access.isEmployee());
        return out;
    }

    public static String normalizeAccountMode(String raw) {
        if (raw == null) return "buyer";
        String m = raw.trim().toLowerCase().replace('-', '_').replace(' ', '_');
        if (m.equals("seller")) return "seller";
        if (m.equals("service_supplier") || m.equals("service_seller") || m.equals("service_pro") || m.equals("services_seller")) {
            return "service_supplier";
        }
        return "buyer";
    }
}
