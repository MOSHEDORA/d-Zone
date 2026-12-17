package com.dzone.app.controller;

import com.dzone.app.config.AppProperties;
import com.dzone.app.repository.AppUserRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthHelper authHelper;
    private final AppUserRepository userRepo;
    private final AppProperties properties;

    public AuthController(
            AuthService authService,
            AuthHelper authHelper,
            AppUserRepository userRepo,
            AppProperties properties
    ) {
        this.authService = authService;
        this.authHelper = authHelper;
        this.userRepo = userRepo;
        this.properties = properties;
    }

    @GetMapping("/google-config")
    public ResponseEntity<Map<String, Object>> googleConfig() {
        String clientId = properties.getGoogle().getClientId();
        boolean configured = clientId != null && !clientId.isBlank();
        return ResponseEntity.ok(Map.of(
                "configured", configured,
                "clientId", configured ? clientId.trim() : ""
        ));
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.register(
                body.get("email"),
                body.get("password"),
                body.get("displayName"),
                body.get("accountMode")
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.login(body.get("email"), body.get("password")));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, Object>> forgotPassword(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.requestPasswordReset(body.get("email")));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, Object>> resetPassword(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.resetPassword(
                body.get("email"),
                body.get("code"),
                body.get("newPassword")
        ));
    }

    @PostMapping("/quick-signin")
    public ResponseEntity<Map<String, Object>> quickSignIn(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.googleOrEmailQuickSignIn(
                body.get("email"),
                body.get("displayName")
        ));
    }

    @PostMapping("/gmail")
    public ResponseEntity<Map<String, Object>> gmailSignIn(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.gmailSignIn(
                body.get("idToken"),
                body.get("email"),
                body.get("displayName")
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        var userOpt = userRepo.findById(principal.uid());
        if (userOpt.isPresent()) {
            return ResponseEntity.ok(authService.buildAuthResponse(userOpt.get()));
        }
        return ResponseEntity.ok(Map.of(
                "user", Map.of(
                        "uid", principal.uid(),
                        "email", principal.email(),
                        "displayName", principal.displayName(),
                        "emailVerified", principal.emailVerified()
                )
        ));
    }
}
