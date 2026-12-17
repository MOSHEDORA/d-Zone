package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AppUserEntity;
import com.dzone.app.repository.AppUserRepository;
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
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class AuthService {

    private final AppUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthHelper authHelper;
    private final AppProperties properties;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public AuthService(
            AppUserRepository userRepo,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthHelper authHelper,
            AppProperties properties
    ) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.authHelper = authHelper;
        this.properties = properties;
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

        String accountMode = "seller".equalsIgnoreCase(accountModeRaw) ? "seller" : "buyer";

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

        return buildAuthResponse(user);
    }

    public Map<String, Object> googleOrEmailQuickSignIn(String emailRaw, String displayNameRaw) {
        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        if (!email.contains("@") || email.length() < 3 || email.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        AppUserEntity user = upsertUserByEmail(email, displayNameRaw);
        return buildAuthResponse(user);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> gmailSignIn(String idToken, String emailRaw, String displayNameRaw) {
        if (idToken != null && !idToken.isBlank()) {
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
                String configuredClientId = properties.getGoogle().getClientId();
                if (configuredClientId != null && !configuredClientId.isBlank()) {
                    String aud = String.valueOf(claims.getOrDefault("aud", ""));
                    if (!configuredClientId.equals(aud)) {
                        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch.");
                    }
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

        String email = emailRaw == null ? "" : emailRaw.trim().toLowerCase();
        if (!email.matches("^[^\\s@]+@(gmail\\.com|googlemail\\.com|[^\\s@]+\\.[^\\s@]+)$") || email.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid Gmail address (e.g. name@gmail.com).");
        }
        AppUserEntity user = upsertUserByEmail(email, displayNameRaw);
        return buildAuthResponse(user);
    }

    private AppUserEntity upsertUserByEmail(String email, String displayNameRaw) {
        return userRepo.findByEmailIgnoreCase(email).map(existing -> {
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

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("user", userMap);
        out.put("profile", user);
        out.put("isAdmin", access.isAdmin());
        out.put("isEmployee", access.isEmployee());
        return out;
    }
}
