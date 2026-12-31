package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AppRuntimeSettingEntity;
import com.dzone.app.repository.AppRuntimeSettingRepository;
import com.dzone.app.security.AuthUserPrincipal;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * Manages runtime environment variables and API keys from the Admin Panel.
 * Values are encrypted at rest with AES-256-GCM, masked on API reads,
 * and hot-applied directly to the live AppProperties bean without restarts.
 */
@Service
public class RuntimeSettingsService {

    private static final Logger log = LoggerFactory.getLogger(RuntimeSettingsService.class);
    private static final Pattern KEY_PATTERN = Pattern.compile("^[A-Z][A-Z0-9_]{1,79}$");
    private static final int GCM_IV_LENGTH = 12;
    private static final int GCM_TAG_BITS = 128;

    /** Bootstrap-only secrets that must stay on the host/Render environment. */
    private static final Set<String> PROTECTED_KEYS = Set.of(
            "JWT_SECRET",
            "DATABASE_URL",
            "SPRING_DATASOURCE_URL",
            "SPRING_DATASOURCE_USERNAME",
            "SPRING_DATASOURCE_PASSWORD",
            "PORT",
            "FLYWAY_ENABLED",
            "H2_CONSOLE_ENABLED"
    );

    public record SettingMeta(
            String key,
            String label,
            String category,
            String valueType, // string | secret | boolean | number
            boolean isSecret,
            boolean requiresRestart,
            String description,
            Supplier<String> getter,
            Consumer<String> setter
    ) {}

    private final AppRuntimeSettingRepository repo;
    private final AppProperties properties;
    private final Environment env;
    private final RealtimeEventService sse;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, String> baselineValues = new ConcurrentHashMap<>();
    private final Map<String, String> effectiveOverrides = new ConcurrentHashMap<>();
    private final List<SettingMeta> catalog;
    private final Map<String, SettingMeta> catalogByKey;
    private SecretKeySpec aesKey;

    public RuntimeSettingsService(
            AppRuntimeSettingRepository repo,
            AppProperties properties,
            Environment env,
            RealtimeEventService sse
    ) {
        this.repo = repo;
        this.properties = properties;
        this.env = env;
        this.sse = sse;
        this.catalog = buildCatalog(properties);
        Map<String, SettingMeta> idx = new LinkedHashMap<>();
        for (SettingMeta m : this.catalog) {
            idx.put(m.key(), m);
        }
        this.catalogByKey = Collections.unmodifiableMap(idx);
    }

    @PostConstruct
    public void init() {
        this.aesKey = deriveEncryptionKey();
        // Snapshot initial values from Render/OS env & application.yml before applying DB overrides
        for (SettingMeta m : catalog) {
            String initial = "";
            if (m.getter() != null) {
                initial = safeStr(m.getter().get());
            } else {
                initial = safeStr(env.getProperty(m.key()));
            }
            baselineValues.put(m.key(), initial);
        }
        reloadFromDatabase();
    }

    private SecretKeySpec deriveEncryptionKey() {
        try {
            String seed = safeStr(properties.getJwt().getSecret());
            if (seed.isBlank()) {
                seed = safeStr(env.getProperty("JWT_SECRET"));
            }
            if (seed.isBlank()) {
                seed = "dzone-local-fallback-runtime-key";
            }
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = md.digest((seed + "|dzone-runtime-settings-v1").getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, "AES");
        } catch (Exception e) {
            throw new IllegalStateException("Failed to initialize runtime settings encryption key", e);
        }
    }

    private String encrypt(String plaintext) {
        if (plaintext == null || plaintext.isEmpty()) return "";
        try {
            byte[] iv = new byte[GCM_IV_LENGTH];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(iv) + ":" + Base64.getEncoder().encodeToString(encrypted);
        } catch (Exception e) {
            throw new IllegalStateException("Encryption failed for runtime setting", e);
        }
    }

    private String decrypt(String stored) {
        if (stored == null || stored.isBlank()) return "";
        int sep = stored.indexOf(':');
        if (sep <= 0) return "";
        try {
            byte[] iv = Base64.getDecoder().decode(stored.substring(0, sep));
            byte[] ct = Base64.getDecoder().decode(stored.substring(sep + 1));
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            return new String(cipher.doFinal(ct), StandardCharsets.UTF_8);
        } catch (Exception e) {
            log.warn("Could not decrypt a runtime setting entry (encryption key may have rotated).");
            return "";
        }
    }

    public synchronized void reloadFromDatabase() {
        effectiveOverrides.clear();
        // Reset known properties to baseline first
        for (SettingMeta m : catalog) {
            if (m.setter() != null) {
                applyToProperty(m, baselineValues.getOrDefault(m.key(), ""));
            }
        }
        List<AppRuntimeSettingEntity> rows = repo.findAll();
        int applied = 0;
        for (AppRuntimeSettingEntity row : rows) {
            String key = row.getEnvKey();
            if (PROTECTED_KEYS.contains(key)) continue;
            String value = decrypt(row.getEncryptedValue());
            effectiveOverrides.put(key, value);
            SettingMeta meta = catalogByKey.get(key);
            if (meta != null && meta.setter() != null) {
                applyToProperty(meta, value);
            }
            applied++;
        }
        if (applied > 0) {
            log.info("Loaded {} encrypted runtime setting override(s) from Admin Panel.", applied);
        }
    }

    /** Returns the Admin-overridden value if set, else OS/Spring env, else empty string. */
    public String getEffectiveValue(String envKey) {
        if (envKey == null || envKey.isBlank()) return "";
        String norm = envKey.trim().toUpperCase(Locale.ROOT);
        if (effectiveOverrides.containsKey(norm)) {
            return safeStr(effectiveOverrides.get(norm));
        }
        String fromEnv = env.getProperty(norm);
        if (fromEnv != null) return fromEnv;
        return safeStr(System.getenv(norm));
    }

    private void applyToProperty(SettingMeta meta, String rawValue) {
        if (meta.setter() == null) return;
        try {
            meta.setter().accept(rawValue == null ? "" : rawValue.trim());
        } catch (Exception e) {
            log.warn("Skipping invalid runtime value for key {}", meta.key());
        }
    }

    public Map<String, Object> listForAdmin() {
        Map<String, AppRuntimeSettingEntity> dbRows = new LinkedHashMap<>();
        for (AppRuntimeSettingEntity r : repo.findAllByOrderByCategoryAscEnvKeyAsc()) {
            dbRows.put(r.getEnvKey(), r);
        }

        List<Map<String, Object>> items = new ArrayList<>();
        int configuredCount = 0;
        int adminOverrideCount = 0;

        for (SettingMeta m : catalog) {
            AppRuntimeSettingEntity row = dbRows.remove(m.key());
            String baseline = baselineValues.getOrDefault(m.key(), "");
            boolean isOverridden = row != null;
            String effective = isOverridden
                    ? decrypt(row.getEncryptedValue())
                    : (m.getter() != null ? safeStr(m.getter().get()) : baseline);
            boolean configured = !effective.isBlank();
            if (configured) configuredCount++;
            if (isOverridden) adminOverrideCount++;

            String source = isOverridden
                    ? "ADMIN_PANEL"
                    : (!safeStr(env.getProperty(m.key())).isBlank()
                        ? "SERVER_ENV"
                        : (configured ? "DEFAULT" : "UNSET"));

            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("key", m.key());
            dto.put("label", m.label());
            dto.put("category", m.category());
            dto.put("valueType", m.valueType());
            dto.put("isSecret", m.isSecret());
            dto.put("requiresRestart", m.requiresRestart());
            dto.put("description", m.description());
            dto.put("configured", configured);
            dto.put("source", source);
            dto.put("overridden", isOverridden);
            dto.put("maskedValue", m.isSecret() ? maskSecret(effective) : effective);
            dto.put("updatedByEmail", row != null ? row.getUpdatedByEmail() : "");
            dto.put("updatedAt", row != null && row.getUpdatedAt() != null ? row.getUpdatedAt().toString() : "");
            items.add(dto);
        }

        // Include custom admin-added env vars
        for (AppRuntimeSettingEntity custom : dbRows.values()) {
            String val = decrypt(custom.getEncryptedValue());
            boolean configured = !val.isBlank();
            if (configured) configuredCount++;
            adminOverrideCount++;
            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("key", custom.getEnvKey());
            dto.put("label", custom.getEnvKey());
            dto.put("category", custom.getCategory().isBlank() ? "custom" : custom.getCategory());
            dto.put("valueType", custom.isSecret() ? "secret" : "string");
            dto.put("isSecret", custom.isSecret());
            dto.put("requiresRestart", false);
            dto.put("description", "Custom environment variable saved via Admin Panel.");
            dto.put("configured", configured);
            dto.put("source", "ADMIN_PANEL");
            dto.put("overridden", true);
            dto.put("maskedValue", custom.isSecret() ? maskSecret(val) : val);
            dto.put("updatedByEmail", custom.getUpdatedByEmail());
            dto.put("updatedAt", custom.getUpdatedAt() != null ? custom.getUpdatedAt().toString() : "");
            items.add(dto);
        }

        List<Map<String, Object>> protectedList = PROTECTED_KEYS.stream()
                .sorted()
                .map(k -> {
                    boolean isSet = !safeStr(env.getProperty(k)).isBlank();
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("key", k);
                    m.put("configured", isSet);
                    return m;
                })
                .toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("settings", items);
        out.put("protectedKeys", protectedList);
        out.put("totalCount", items.size());
        out.put("configuredCount", configuredCount);
        out.put("adminOverrideCount", adminOverrideCount);
        out.put("categories", List.of(
                Map.of("id", "affiliate", "label", "Affiliate & Compare"),
                Map.of("id", "payments", "label", "Payments (Razorpay)"),
                Map.of("id", "auth", "label", "Google Auth & Access"),
                Map.of("id", "email", "label", "Email (Resend)"),
                Map.of("id", "geo", "label", "Maps & Geo-Dispatch"),
                Map.of("id", "logistics", "label", "Couriers & Logistics"),
                Map.of("id", "platform", "label", "Platform & CORS"),
                Map.of("id", "infra", "label", "AI, Search & Kafka"),
                Map.of("id", "custom", "label", "Custom Keys")
        ));
        return out;
    }

    @Transactional
    public Map<String, Object> saveBatch(AuthUserPrincipal admin, List<Map<String, Object>> entries) {
        if (entries == null || entries.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No environment entries provided.");
        }
        String actorEmail = admin != null && admin.email() != null ? admin.email() : "admin";
        List<String> updatedKeys = new ArrayList<>();

        for (Map<String, Object> entry : entries) {
            if (entry == null) continue;
            String rawKey = safeStr(entry.get("key") != null ? String.valueOf(entry.get("key")) : "").toUpperCase(Locale.ROOT);
            if (!KEY_PATTERN.matcher(rawKey).matches()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid env key format: " + rawKey + ". Use UPPER_SNAKE_CASE.");
            }
            if (PROTECTED_KEYS.contains(rawKey)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, rawKey + " is a bootstrap-only server secret and cannot be overridden from the Admin Panel.");
            }
            Object rawValObj = entry.get("value");
            if (rawValObj == null) continue;
            String rawVal = String.valueOf(rawValObj).trim();
            if (rawVal.length() > 4096) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Value too long for " + rawKey + " (max 4096 chars).");
            }
            // Skip placeholder masked strings accidentally re-submitted by client
            if (rawVal.startsWith("••••")) continue;

            SettingMeta meta = catalogByKey.get(rawKey);
            if (meta != null) {
                validateTypedValue(meta, rawVal);
            }

            AppRuntimeSettingEntity row = repo.findById(rawKey).orElseGet(AppRuntimeSettingEntity::new);
            row.setEnvKey(rawKey);
            row.setEncryptedValue(encrypt(rawVal));
            if (meta != null) {
                row.setSecret(meta.isSecret());
                row.setCategory(meta.category());
            } else {
                boolean isSecret = !Boolean.FALSE.equals(entry.get("isSecret"));
                row.setSecret(isSecret);
                String cat = safeStr(entry.get("category") != null ? String.valueOf(entry.get("category")) : "custom");
                row.setCategory(cat.isBlank() ? "custom" : (cat.length() <= 40 ? cat : cat.substring(0, 40)));
            }
            row.setUpdatedByEmail(actorEmail);
            repo.save(row);

            effectiveOverrides.put(rawKey, rawVal);
            if (meta != null && meta.setter() != null) {
                applyToProperty(meta, rawVal);
            }
            updatedKeys.add(rawKey);
        }

        if (!updatedKeys.isEmpty()) {
            log.info("Admin {} updated {} runtime setting(s): {}", actorEmail, updatedKeys.size(), updatedKeys);
            sse.publish("admin", null);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("updatedKeys", updatedKeys);
        out.put("payload", listForAdmin());
        return out;
    }

    @Transactional
    public Map<String, Object> deleteOverride(AuthUserPrincipal admin, String rawKey) {
        String key = safeStr(rawKey).toUpperCase(Locale.ROOT);
        if (!repo.existsById(key)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No Admin override exists for " + key);
        }
        repo.deleteById(key);
        effectiveOverrides.remove(key);
        SettingMeta meta = catalogByKey.get(key);
        if (meta != null && meta.setter() != null) {
            applyToProperty(meta, baselineValues.getOrDefault(key, ""));
        }
        String actorEmail = admin != null && admin.email() != null ? admin.email() : "admin";
        log.info("Admin {} reset runtime setting override: {}", actorEmail, key);
        sse.publish("admin", null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("resetKey", key);
        out.put("payload", listForAdmin());
        return out;
    }

    private void validateTypedValue(SettingMeta meta, String val) {
        if (val.isEmpty()) return;
        if ("boolean".equals(meta.valueType())) {
            if (!"true".equalsIgnoreCase(val) && !"false".equalsIgnoreCase(val)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, meta.key() + " must be 'true' or 'false'.");
            }
        } else if ("number".equals(meta.valueType())) {
            try {
                Double.parseDouble(val);
            } catch (NumberFormatException e) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, meta.key() + " must be a valid number.");
            }
        }
    }

    private static String maskSecret(String val) {
        if (val == null || val.isBlank()) return "";
        if (val.length() <= 4) return "••••";
        return "••••" + val.substring(val.length() - 4);
    }

    private static String safeStr(String s) {
        return s == null ? "" : s.trim();
    }

    private static List<SettingMeta> buildCatalog(AppProperties p) {
        List<SettingMeta> list = new ArrayList<>();
        // 1. Affiliate & Price Compare
        list.add(new SettingMeta("AFFILIATE_ENABLED", "Enable Affiliate Engine", "affiliate", "boolean", false, false,
                "Master switch for the 10-store affiliate comparison router.",
                () -> String.valueOf(p.getAffiliate().isEnabled()),
                v -> p.getAffiliate().setEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("AMAZON_AFFILIATE_TAG", "Amazon Associates Tag", "affiliate", "string", false, false,
                "Your approved Amazon.in Associates tracking tag (e.g. doraapps777-21).",
                () -> p.getAffiliate().getAmazonTag(),
                v -> p.getAffiliate().setAmazonTag(v)));
        list.add(new SettingMeta("AMAZON_CREATORS_CREDENTIAL_ID", "Amazon Creators API Credential ID", "affiliate", "secret", true, false,
                "OAuth 2.0 Credential ID from Associates Central → Tools → Creators API.",
                () -> p.getAffiliate().getAmazonCredentialId(),
                v -> p.getAffiliate().setAmazonCredentialId(v)));
        list.add(new SettingMeta("AMAZON_CREATORS_CREDENTIAL_SECRET", "Amazon Creators API Credential Secret", "affiliate", "secret", true, false,
                "OAuth 2.0 Credential Secret from Associates Central → Tools → Creators API (shown once on creation).",
                () -> p.getAffiliate().getAmazonCredentialSecret(),
                v -> p.getAffiliate().setAmazonCredentialSecret(v)));
        list.add(new SettingMeta("AMAZON_CREATORS_CREDENTIAL_VERSION", "Amazon Creators API Version", "affiliate", "string", false, false,
                "Credential version for OAuth endpoint: 3.2 (LWA India/EU default), 2.2 (Cognito India/EU), 3.1/2.1 (NA), 3.3/2.3 (FE).",
                () -> p.getAffiliate().getAmazonCredentialVersion(),
                v -> p.getAffiliate().setAmazonCredentialVersion(v)));
        list.add(new SettingMeta("AMAZON_CREATORS_MARKETPLACE", "Amazon Creators Marketplace", "affiliate", "string", false, false,
                "Target Amazon locale header (x-marketplace). Default: www.amazon.in.",
                () -> p.getAffiliate().getAmazonMarketplace(),
                v -> p.getAffiliate().setAmazonMarketplace(v)));
        list.add(new SettingMeta("AMAZON_PAAPI_ACCESS_KEY", "Amazon PA-API Access Key (Legacy)", "affiliate", "secret", true, false,
                "Deprecated PA-API 5.0 access key — use Amazon Creators API credentials above instead.",
                () -> p.getAffiliate().getAmazonAccessKey(),
                v -> p.getAffiliate().setAmazonAccessKey(v)));
        list.add(new SettingMeta("AMAZON_PAAPI_SECRET_KEY", "Amazon PA-API Secret Key (Legacy)", "affiliate", "secret", true, false,
                "Deprecated PA-API 5.0 secret key — use Amazon Creators API credentials above instead.",
                () -> p.getAffiliate().getAmazonSecretKey(),
                v -> p.getAffiliate().setAmazonSecretKey(v)));
        list.add(new SettingMeta("AMAZON_PAAPI_REGION", "Amazon PA-API Region (Legacy)", "affiliate", "string", false, false,
                "Legacy PA-API 5.0 region (default: eu-west-1 for Amazon India).",
                () -> p.getAffiliate().getAmazonRegion(),
                v -> p.getAffiliate().setAmazonRegion(v)));
        list.add(new SettingMeta("AMAZON_PAAPI_HOST", "Amazon PA-API Host (Legacy)", "affiliate", "string", false, false,
                "Legacy PA-API 5.0 host (default: webservices.amazon.in).",
                () -> p.getAffiliate().getAmazonHost(),
                v -> p.getAffiliate().setAmazonHost(v)));
        list.add(new SettingMeta("FLIPKART_AFFILIATE_ID", "Flipkart Affiliate ID", "affiliate", "string", false, false,
                "Your Flipkart Affiliate tracking ID (affid).",
                () -> p.getAffiliate().getFlipkartId(),
                v -> p.getAffiliate().setFlipkartId(v)));
        list.add(new SettingMeta("FLIPKART_AFFILIATE_TOKEN", "Flipkart Affiliate API Token", "affiliate", "secret", true, false,
                "API token for live Flipkart product feed & prices.",
                () -> p.getAffiliate().getFlipkartToken(),
                v -> p.getAffiliate().setFlipkartToken(v)));
        list.add(new SettingMeta("CUELINKS_CHANNEL_ID", "Cuelinks Channel ID", "affiliate", "string", false, false,
                "Single channel ID covering Meesho, Myntra, Croma, AJIO, BigBasket, Nykaa, Tata CLiQ & JioMart.",
                () -> p.getAffiliate().getCuelinksChannelId(),
                v -> p.getAffiliate().setCuelinksChannelId(v)));
        list.add(new SettingMeta("CUELINKS_API_TOKEN", "Cuelinks API Token", "affiliate", "secret", true, false,
                "API token for Cuelinks deeplink & reporting integration.",
                () -> p.getAffiliate().getCuelinksToken(),
                v -> p.getAffiliate().setCuelinksToken(v)));
        list.add(new SettingMeta("EARNKARO_AFFILIATE_ID", "EarnKaro Affiliate ID", "affiliate", "string", false, false,
                "Optional EarnKaro / ProfitLink partner ID fallback.",
                () -> p.getAffiliate().getEarnkaroId(),
                v -> p.getAffiliate().setEarnkaroId(v)));
        list.add(new SettingMeta("MEESHO_AFFILIATE_ID", "Meesho Partner ID", "affiliate", "string", false, false,
                "Direct Meesho affiliate/sub-ID (overrides network wrapper if set).",
                () -> p.getAffiliate().getMeeshoPartnerId(),
                v -> p.getAffiliate().setMeeshoPartnerId(v)));
        list.add(new SettingMeta("MYNTRA_AFFILIATE_ID", "Myntra Partner ID", "affiliate", "string", false, false,
                "Direct Myntra affiliate/sub-ID.",
                () -> p.getAffiliate().getMyntraPartnerId(),
                v -> p.getAffiliate().setMyntraPartnerId(v)));
        list.add(new SettingMeta("CROMA_AFFILIATE_ID", "Croma Partner ID", "affiliate", "string", false, false,
                "Direct Croma affiliate/sub-ID.",
                () -> p.getAffiliate().getCromaPartnerId(),
                v -> p.getAffiliate().setCromaPartnerId(v)));
        list.add(new SettingMeta("AJIO_AFFILIATE_ID", "AJIO Partner ID", "affiliate", "string", false, false,
                "Direct AJIO affiliate/sub-ID.",
                () -> p.getAffiliate().getAjioPartnerId(),
                v -> p.getAffiliate().setAjioPartnerId(v)));
        list.add(new SettingMeta("BIGBASKET_AFFILIATE_ID", "BigBasket Partner ID", "affiliate", "string", false, false,
                "Direct BigBasket affiliate/sub-ID.",
                () -> p.getAffiliate().getBigbasketPartnerId(),
                v -> p.getAffiliate().setBigbasketPartnerId(v)));
        list.add(new SettingMeta("NYKAA_AFFILIATE_ID", "Nykaa Partner ID", "affiliate", "string", false, false,
                "Direct Nykaa affiliate/sub-ID.",
                () -> p.getAffiliate().getNykaaPartnerId(),
                v -> p.getAffiliate().setNykaaPartnerId(v)));
        list.add(new SettingMeta("TATACLIQ_AFFILIATE_ID", "Tata CLiQ Partner ID", "affiliate", "string", false, false,
                "Direct Tata CLiQ affiliate/sub-ID.",
                () -> p.getAffiliate().getTatacliqPartnerId(),
                v -> p.getAffiliate().setTatacliqPartnerId(v)));
        list.add(new SettingMeta("JIOMART_AFFILIATE_ID", "JioMart Partner ID", "affiliate", "string", false, false,
                "Direct JioMart affiliate/sub-ID.",
                () -> p.getAffiliate().getJiomartPartnerId(),
                v -> p.getAffiliate().setJiomartPartnerId(v)));
        list.add(new SettingMeta("AFFILIATE_REFRESH_ENABLED", "Auto Price Refresh", "affiliate", "boolean", false, false,
                "Enable scheduled affiliate price history snapshots.",
                () -> String.valueOf(p.getAffiliate().isRefreshEnabled()),
                v -> p.getAffiliate().setRefreshEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("AFFILIATE_DISCOVERY_ENABLED", "Auto 15-Min Product Discovery", "affiliate", "boolean", false, false,
                "Automatically rotate and discover Amazon, Flipkart & Meesho affiliate products every 15 minutes.",
                () -> String.valueOf(p.getAffiliate().isDiscoveryEnabled()),
                v -> p.getAffiliate().setDiscoveryEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("AFFILIATE_SNAPSHOT_RETENTION_DAYS", "Price History Retention (days)", "affiliate", "number", false, false,
                "Number of days to keep historical price snapshots (default: 180).",
                () -> String.valueOf(p.getAffiliate().getSnapshotRetentionDays()),
                v -> p.getAffiliate().setSnapshotRetentionDays((int) Math.max(7, Double.parseDouble(v)))));

        // 2. Payments (Razorpay)
        list.add(new SettingMeta("RAZORPAY_KEY_ID", "Razorpay Key ID", "payments", "string", false, false,
                "Public Razorpay Key ID (rzp_test_... or rzp_live_...).",
                () -> p.getPayments().getRazorpayKeyId(),
                v -> p.getPayments().setRazorpayKeyId(v)));
        list.add(new SettingMeta("RAZORPAY_KEY_SECRET", "Razorpay Key Secret", "payments", "secret", true, false,
                "Private Razorpay API secret used to create & verify orders.",
                () -> p.getPayments().getRazorpayKeySecret(),
                v -> p.getPayments().setRazorpayKeySecret(v)));
        list.add(new SettingMeta("RAZORPAY_WEBHOOK_SECRET", "Razorpay Webhook Secret", "payments", "secret", true, false,
                "HMAC secret verifying incoming Razorpay payment webhooks.",
                () -> p.getPayments().getRazorpayWebhookSecret(),
                v -> p.getPayments().setRazorpayWebhookSecret(v)));

        // 3. Google Auth & Access
        list.add(new SettingMeta("GOOGLE_CLIENT_ID", "Google OAuth Client ID", "auth", "string", false, false,
                "Web OAuth 2.0 Client ID used for verifying Google Sign-In tokens.",
                () -> p.getGoogle().getClientId(),
                v -> p.getGoogle().setClientId(v)));
        list.add(new SettingMeta("PRIMARY_ADMIN_EMAIL", "Primary Admin Email", "auth", "string", false, false,
                "Root administrator Google/account email.",
                () -> p.getAccess().getPrimaryAdminEmail(),
                v -> p.getAccess().setPrimaryAdminEmail(v)));
        list.add(new SettingMeta("ADDITIONAL_ADMIN_EMAILS", "Additional Admin Emails", "auth", "string", false, false,
                "Comma-separated extra admin emails.",
                () -> p.getAccess().getAdditionalAdminEmails(),
                v -> p.getAccess().setAdditionalAdminEmails(v)));
        list.add(new SettingMeta("ALLOW_QUICK_SIGNIN", "Allow Quick Sign-In", "auth", "boolean", false, false,
                "Development convenience toggle — keep false in production.",
                () -> String.valueOf(p.getAuth().isAllowQuickSignin()),
                v -> p.getAuth().setAllowQuickSignin(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("ALLOW_DEV_RESET_CODE", "Allow Dev Reset Code", "auth", "boolean", false, false,
                "Return reset code in API response when email isn't set (dev only).",
                () -> String.valueOf(p.getAuth().isAllowDevResetCode()),
                v -> p.getAuth().setAllowDevResetCode(Boolean.parseBoolean(v))));

        // 4. Email (Resend)
        list.add(new SettingMeta("RESEND_API_KEY", "Resend Email API Key", "email", "secret", true, false,
                "API key for sending password reset & transactional emails via Resend.",
                null, null));
        list.add(new SettingMeta("MAIL_FROM", "Mail From Address", "email", "string", false, false,
                "Sender identity (e.g. D-Zone <noreply@yourdomain.com>).",
                null, null));

        // 5. Maps & Geo-Dispatch
        list.add(new SettingMeta("GOOGLE_MAPS_API_KEY", "Google Maps API Key", "geo", "secret", true, false,
                "Key for geocoding, distance matrix & live routing fallback.",
                () -> p.getGeo().getGoogleMapsApiKey(),
                v -> p.getGeo().setGoogleMapsApiKey(v)));
        list.add(new SettingMeta("GEOAPIFY_API_KEY", "Geoapify API Key", "geo", "secret", true, false,
                "Key for map tiles, autocomplete & reverse geocoding.",
                () -> p.getGeo().getGeoapifyApiKey(),
                v -> p.getGeo().setGeoapifyApiKey(v)));
        list.add(new SettingMeta("GEO_DISPATCH_RINGS_KM", "Dispatch Rings (km)", "geo", "string", false, false,
                "Comma-separated vendor alert radii (default: 5,15,40,100,5000).",
                () -> p.getGeo().getRingsKm(),
                v -> p.getGeo().setRingsKm(v)));
        list.add(new SettingMeta("GEO_DISPATCH_RING_TIMEOUT_SECONDS", "Ring Timeout (sec)", "geo", "number", false, false,
                "Seconds before expanding to next vendor radius ring.",
                () -> String.valueOf(p.getGeo().getRingTimeoutSeconds()),
                v -> p.getGeo().setRingTimeoutSeconds((int) Math.max(5, Double.parseDouble(v)))));
        list.add(new SettingMeta("GEO_DISPATCH_APP_TEAM_TIMEOUT_SECONDS", "App Team Escalation (sec)", "geo", "number", false, false,
                "Seconds before escalating unaccepted orders to Employee dispatch.",
                () -> String.valueOf(p.getGeo().getAppTeamTimeoutSeconds()),
                v -> p.getGeo().setAppTeamTimeoutSeconds((int) Math.max(15, Double.parseDouble(v)))));

        // 6. Logistics & Couriers
        list.add(new SettingMeta("LOGISTICS_WEBHOOK_SECRET", "Logistics Webhook Secret", "logistics", "secret", true, false,
                "Shared secret authenticating courier tracking callbacks.",
                () -> p.getLogistics().getWebhookSecret(),
                v -> p.getLogistics().setWebhookSecret(v)));
        list.add(new SettingMeta("DELHIVERY_API_TOKEN", "Delhivery API Token", "logistics", "secret", true, false,
                "Delhivery live shipment & tracking token.",
                () -> p.getLogistics().getDelhiveryToken(),
                v -> p.getLogistics().setDelhiveryToken(v)));
        list.add(new SettingMeta("BLUEDART_API_KEY", "Blue Dart API Key", "logistics", "secret", true, false,
                "Blue Dart integration API key.",
                () -> p.getLogistics().getBluedartApiKey(),
                v -> p.getLogistics().setBluedartApiKey(v)));
        list.add(new SettingMeta("SHIPROCKET_API_TOKEN", "Shiprocket API Token", "logistics", "secret", true, false,
                "Shiprocket courier aggregation token.",
                () -> p.getLogistics().getShiprocketToken(),
                v -> p.getLogistics().setShiprocketToken(v)));
        list.add(new SettingMeta("DZONE_LOCAL_MAX_DISTANCE_KM", "Local Max Distance (km)", "logistics", "number", false, false,
                "Cutoff distance for local rider vs courier hub delivery (default: 35).",
                () -> String.valueOf(p.getLogistics().getLocalMaxDistanceKm()),
                v -> p.getLogistics().setLocalMaxDistanceKm(Math.max(1, Double.parseDouble(v)))));

        // 7. Platform & CORS
        list.add(new SettingMeta("PLATFORM_FEE_RATE", "Platform Fee Rate", "platform", "number", false, false,
                "Default commission fraction (0.08 = 8%).",
                () -> String.valueOf(p.getCommerce().getPlatformFeeRate()),
                v -> p.getCommerce().setPlatformFeeRate(Math.max(0.0, Math.min(0.5, Double.parseDouble(v))))));
        list.add(new SettingMeta("CORS_ALLOWED_ORIGINS", "CORS Allowed Origins", "platform", "string", false, true,
                "Comma-separated allowed web origins. Restart may be needed for CORS cache.",
                () -> p.getCors().getAllowedOrigins(),
                v -> p.getCors().setAllowedOrigins(v)));
        list.add(new SettingMeta("DZONE_KEEPALIVE_ENABLED", "Render Keep-Alive Enabled", "platform", "boolean", false, false,
                "Self-ping toggle to prevent free-tier cold sleeps.",
                () -> String.valueOf(p.getKeepalive().isEnabled()),
                v -> p.getKeepalive().setEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("DZONE_KEEPALIVE_URL", "Render Keep-Alive URL", "platform", "string", false, false,
                "Public backend health URL for keep-alive pings.",
                () -> p.getKeepalive().getTargetUrl(),
                v -> p.getKeepalive().setTargetUrl(v)));

        // 8. AI, Search & Kafka
        list.add(new SettingMeta("DZONE_PYTHON_ENABLED", "Python ML / DORA Engine", "infra", "boolean", false, false,
                "Toggle local Python ML sidecar bridge.",
                () -> String.valueOf(p.getPythonMl().isEnabled()),
                v -> p.getPythonMl().setEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("DZONE_PYTHON_TIMEOUT_SECONDS", "Python Timeout (sec)", "infra", "number", false, false,
                "Execution timeout for Python ML calls (default: 30).",
                () -> String.valueOf(p.getPythonMl().getTimeoutSeconds()),
                v -> p.getPythonMl().setTimeoutSeconds((int) Math.max(3, Double.parseDouble(v)))));
        list.add(new SettingMeta("DZONE_SOLR_ENABLED", "Apache Solr Enabled", "infra", "boolean", false, true,
                "Enable Solr product indexing (SQL fallback runs if false).",
                () -> String.valueOf(p.getSolr().isEnabled()),
                v -> p.getSolr().setEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("DZONE_SOLR_URL", "Apache Solr URL", "infra", "string", false, false,
                "Base URL of Solr instance (e.g. http://localhost:8983/solr).",
                () -> p.getSolr().getUrl(),
                v -> p.getSolr().setUrl(v)));
        list.add(new SettingMeta("DZONE_SOLR_CORE", "Apache Solr Core", "infra", "string", false, false,
                "Solr core name (default: dzone_products).",
                () -> p.getSolr().getCore(),
                v -> p.getSolr().setCore(v)));
        list.add(new SettingMeta("DZONE_KAFKA_ENABLED", "Apache Kafka Enabled", "infra", "boolean", false, true,
                "Enable Kafka event streaming (requires restart).",
                () -> String.valueOf(p.getKafka().isEnabled()),
                v -> p.getKafka().setEnabled(Boolean.parseBoolean(v))));
        list.add(new SettingMeta("KAFKA_BOOTSTRAP_SERVERS", "Kafka Bootstrap Servers", "infra", "string", false, true,
                "Kafka broker host:port list (requires restart).",
                () -> p.getKafka().getBootstrapServers(),
                v -> p.getKafka().setBootstrapServers(v)));
        list.add(new SettingMeta("KAFKA_CONSUMER_GROUP", "Kafka Consumer Group", "infra", "string", false, true,
                "Kafka consumer group ID (requires restart).",
                () -> p.getKafka().getGroupId(),
                v -> p.getKafka().setGroupId(v)));
        list.add(new SettingMeta("KAFKA_TOPIC_PREFIX", "Kafka Topic Prefix", "infra", "string", false, true,
                "Prefix for domain Kafka topics (default: dzone.events).",
                () -> p.getKafka().getTopicPrefix(),
                v -> p.getKafka().setTopicPrefix(v)));

        return Collections.unmodifiableList(list);
    }
}
