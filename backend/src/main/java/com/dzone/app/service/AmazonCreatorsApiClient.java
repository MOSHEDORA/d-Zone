package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Native Java 17 client for the Amazon Creators API (replacement for deprecated PA-API 5.0).
 * Implements the exact OAuth 2.0 client_credentials flow (LWA v3.x and Cognito v2.x)
 * and catalog/feed endpoints from @amzn/creatorsapi-nodejs-sdk without requiring Node.js at runtime.
 */
@Service
public class AmazonCreatorsApiClient {

    private static final Logger log = LoggerFactory.getLogger(AmazonCreatorsApiClient.class);

    private static final String DEFAULT_BASE_URL = "https://creatorsapi.amazon";
    private static final String DEFAULT_VERSION = "3.2";
    private static final String DEFAULT_MARKETPLACE = "www.amazon.in";
    private static final String COGNITO_SCOPE = "creatorsapi/default";
    private static final String LWA_SCOPE = "creatorsapi::default";
    private static final String USER_AGENT = "dzone-creatorsapi-java/1.0";
    private static final int MAX_ITEMS_PER_BATCH = 10;
    private static final int TOKEN_EXPIRY_BUFFER_SECONDS = 30;
    private static final int MAX_RETRIES = 2;

    private static final List<String> DEFAULT_ITEM_RESOURCES = List.of(
            "browseNodeInfo.browseNodes",
            "customerReviews.count",
            "customerReviews.starRating",
            "images.primary.highRes",
            "images.primary.large",
            "images.primary.medium",
            "itemInfo.byLineInfo",
            "itemInfo.classifications",
            "itemInfo.features",
            "itemInfo.title",
            "offersV2.listings.availability",
            "offersV2.listings.condition",
            "offersV2.listings.isBuyBoxWinner",
            "offersV2.listings.merchantInfo",
            "offersV2.listings.price",
            "parentASIN"
    );

    public record CreatorsCatalogItem(
            String asin,
            String parentAsin,
            String title,
            String brand,
            String manufacturer,
            List<String> features,
            String imageUrl,
            String detailPageUrl,
            double price,
            double mrp,
            String currency,
            String availability,
            String condition,
            boolean buyBoxWinner,
            String merchantName,
            double starRating,
            int reviewCount,
            String productGroup,
            String binding,
            String browseNodeName,
            String suggestedCategory
    ) {}

    public record SearchResponse(
            int totalResultCount,
            String searchUrl,
            List<CreatorsCatalogItem> items,
            List<String> errors
    ) {}

    public record FeedInfo(
            String feedName,
            String feedType,
            long size,
            String md5,
            String lastUpdated
    ) {}

    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private volatile String cachedToken;
    private volatile Instant tokenExpiresAt = Instant.EPOCH;
    private volatile String cachedConfigSignature = "";
    private final Object tokenLock = new Object();

    public AmazonCreatorsApiClient(AppProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public boolean isConfigured() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        return isNonBlank(cfg.getAmazonCredentialId()) && isNonBlank(cfg.getAmazonCredentialSecret());
    }

    public String getEffectiveVersion() {
        String v = properties.getAffiliate().getAmazonCredentialVersion();
        return isNonBlank(v) ? v.trim() : DEFAULT_VERSION;
    }

    public String getEffectiveMarketplace() {
        String mp = properties.getAffiliate().getAmazonMarketplace();
        return isNonBlank(mp) ? mp.trim() : DEFAULT_MARKETPLACE;
    }

    public String getEffectivePartnerTag() {
        String tag = properties.getAffiliate().getAmazonTag();
        return isNonBlank(tag) ? tag.trim() : "doraapps777-21";
    }

    public SearchResponse searchItems(
            String keywords,
            String searchIndex,
            Integer itemCount,
            Integer itemPage,
            String brand,
            String browseNodeId
    ) {
        ensureConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerTag", getEffectivePartnerTag());
        if (isNonBlank(keywords)) body.put("keywords", keywords.trim());
        if (isNonBlank(searchIndex)) body.put("searchIndex", searchIndex.trim());
        if (isNonBlank(brand)) body.put("brand", brand.trim());
        if (isNonBlank(browseNodeId)) body.put("browseNodeId", browseNodeId.trim());
        int count = itemCount == null ? 10 : Math.max(1, Math.min(10, itemCount));
        int page = itemPage == null ? 1 : Math.max(1, Math.min(10, itemPage));
        body.put("itemCount", count);
        body.put("itemPage", page);
        body.put("resources", DEFAULT_ITEM_RESOURCES);

        JsonNode root = postCatalog("/catalog/v1/searchItems", body);
        List<String> errors = parseErrors(root.path("errors"));
        JsonNode resultNode = root.path("searchResult");
        int totalCount = resultNode.path("totalResultCount").asInt(0);
        String searchUrl = resultNode.path("searchURL").asText("");
        List<CreatorsCatalogItem> items = parseItemsArray(resultNode.path("items"));
        return new SearchResponse(totalCount, searchUrl, items, errors);
    }

    /**
     * Batch-fetches item details by ASIN (automatically splits into chunks of 10).
     */
    public Map<String, CreatorsCatalogItem> getItemsByAsins(List<String> rawAsins) {
        ensureConfigured();
        List<String> cleanAsins = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (String a : rawAsins) {
            if (!isNonBlank(a)) continue;
            String norm = a.trim().toUpperCase(Locale.ROOT);
            if (seen.add(norm)) cleanAsins.add(norm);
        }
        if (cleanAsins.isEmpty()) return Map.of();

        Map<String, CreatorsCatalogItem> byAsin = new LinkedHashMap<>();
        for (int i = 0; i < cleanAsins.size(); i += MAX_ITEMS_PER_BATCH) {
            if (i > 0) {
                // Respect default 1 TPS starting quota for new Creators API credentials.
                sleepQuietly(1050L);
            }
            List<String> batch = cleanAsins.subList(i, Math.min(cleanAsins.size(), i + MAX_ITEMS_PER_BATCH));
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("partnerTag", getEffectivePartnerTag());
            body.put("itemIds", batch);
            body.put("resources", DEFAULT_ITEM_RESOURCES);

            JsonNode root = postCatalog("/catalog/v1/getItems", body);
            List<CreatorsCatalogItem> parsed = parseItemsArray(root.path("itemsResult").path("items"));
            for (CreatorsCatalogItem item : parsed) {
                if (isNonBlank(item.asin())) {
                    byAsin.put(item.asin().toUpperCase(Locale.ROOT), item);
                }
            }
            List<String> errors = parseErrors(root.path("errors"));
            if (!errors.isEmpty()) {
                log.debug("Creators API getItems partial errors for batch {}: {}", batch, errors);
            }
        }
        return byAsin;
    }

    public JsonNode getVariations(String asin, Integer variationPage, Integer variationCount) {
        ensureConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerTag", getEffectivePartnerTag());
        body.put("asin", asin.trim().toUpperCase(Locale.ROOT));
        if (variationPage != null) body.put("variationPage", Math.max(1, variationPage));
        if (variationCount != null) body.put("variationCount", Math.max(1, Math.min(10, variationCount)));
        body.put("resources", DEFAULT_ITEM_RESOURCES);
        return postCatalog("/catalog/v1/getVariations", body);
    }

    public JsonNode getBrowseNodes(List<String> browseNodeIds) {
        ensureConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerTag", getEffectivePartnerTag());
        body.put("browseNodeIds", browseNodeIds);
        return postCatalog("/catalog/v1/getBrowseNodes", body);
    }

    public List<FeedInfo> listFeeds() {
        ensureConfigured();
        JsonNode root = postCatalog("/catalog/v1/listFeeds", Map.of());
        JsonNode feedsNode = root.path("feeds");
        List<FeedInfo> out = new ArrayList<>();
        if (feedsNode.isArray()) {
            for (JsonNode n : feedsNode) {
                out.add(new FeedInfo(
                        n.path("feedName").asText(""),
                        n.path("feedType").asText(""),
                        n.path("size").asLong(0L),
                        n.path("md5").asText(""),
                        n.path("lastUpdated").asText("")
                ));
            }
        }
        return out;
    }

    public String getFeedUrl(String feedName) {
        ensureConfigured();
        if (!isNonBlank(feedName)) {
            throw new IllegalArgumentException("feedName is required.");
        }
        JsonNode root = postCatalog("/catalog/v1/getFeed", Map.of("feedName", feedName.trim()));
        return root.path("url").asText("");
    }

    private JsonNode postCatalog(String path, Map<String, Object> body) {
        String baseUrl = resolveBaseUrl();
        String url = baseUrl + path;
        String marketplace = getEffectiveMarketplace();
        String version = getEffectiveVersion();
        String jsonBody;
        try {
            jsonBody = objectMapper.writeValueAsString(body);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize Creators API request", e);
        }

        boolean retriedAuth = false;
        int attempt = 0;
        while (true) {
            attempt++;
            String token = getValidToken(false);
            String authHeader = isLwa(version)
                    ? "Bearer " + token
                    : "Bearer " + token + ", Version " + version;

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(25))
                    .header("Authorization", authHeader)
                    .header("x-marketplace", marketplace)
                    .header("Content-Type", "application/json; charset=utf-8")
                    .header("Accept", "application/json")
                    .header("User-Agent", USER_AGENT)
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> resp;
            try {
                resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                throw new CreatorsApiException(500, "Creators API request interrupted.");
            } catch (Exception e) {
                throw new CreatorsApiException(502, "Creators API network error: " + e.getMessage());
            }

            int status = resp.statusCode();
            if (status >= 200 && status < 300) {
                try {
                    String respBody = resp.body();
                    if (!isNonBlank(respBody)) return objectMapper.createObjectNode();
                    return objectMapper.readTree(respBody);
                } catch (Exception e) {
                    throw new CreatorsApiException(502, "Invalid JSON received from Creators API.");
                }
            }

            if (status == 401 && !retriedAuth) {
                retriedAuth = true;
                clearToken();
                continue;
            }

            if ((status == 429 || status == 503) && attempt <= MAX_RETRIES) {
                long backoffMs = resolveBackoffMs(resp, attempt);
                sleepQuietly(backoffMs);
                continue;
            }

            String detail = extractErrorMessage(resp.body());
            throw new CreatorsApiException(status,
                    "Amazon Creators API returned HTTP " + status + (detail.isEmpty() ? "" : ": " + detail));
        }
    }

    private String getValidToken(boolean forceRefresh) {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        String credId = safeTrim(cfg.getAmazonCredentialId());
        String credSecret = safeTrim(cfg.getAmazonCredentialSecret());
        String version = getEffectiveVersion();
        String tokenEndpoint = resolveTokenEndpoint(version, cfg.getAmazonAuthEndpoint());
        String signature = credId + "|" + Integer.toHexString(credSecret.hashCode()) + "|" + version + "|" + tokenEndpoint;

        if (!forceRefresh
                && cachedToken != null
                && signature.equals(cachedConfigSignature)
                && Instant.now().isBefore(tokenExpiresAt)) {
            return cachedToken;
        }

        synchronized (tokenLock) {
            if (!forceRefresh
                    && cachedToken != null
                    && signature.equals(cachedConfigSignature)
                    && Instant.now().isBefore(tokenExpiresAt)) {
                return cachedToken;
            }

            boolean lwa = isLwa(version);
            String scope = lwa ? LWA_SCOPE : COGNITO_SCOPE;
            String contentType;
            String requestBody;
            if (lwa) {
                contentType = "application/json";
                try {
                    requestBody = objectMapper.writeValueAsString(Map.of(
                            "grant_type", "client_credentials",
                            "client_id", credId,
                            "client_secret", credSecret,
                            "scope", scope
                    ));
                } catch (Exception e) {
                    throw new IllegalStateException("Failed to serialize OAuth2 token request", e);
                }
            } else {
                contentType = "application/x-www-form-urlencoded";
                requestBody = "grant_type=client_credentials"
                        + "&client_id=" + urlEncode(credId)
                        + "&client_secret=" + urlEncode(credSecret)
                        + "&scope=" + urlEncode(scope);
            }

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(tokenEndpoint))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", contentType)
                    .header("Accept", "application/json")
                    .header("User-Agent", USER_AGENT)
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> resp;
            try {
                resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                throw new CreatorsApiException(500, "Creators API OAuth2 request interrupted.");
            } catch (Exception e) {
                clearToken();
                throw new CreatorsApiException(502, "Creators API OAuth2 network error: " + e.getMessage());
            }

            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                clearToken();
                String detail = extractErrorMessage(resp.body());
                throw new CreatorsApiException(resp.statusCode(),
                        "Amazon OAuth2 token request failed (HTTP " + resp.statusCode() + ")"
                                + (detail.isEmpty() ? "" : ": " + detail));
            }

            try {
                JsonNode tokenJson = objectMapper.readTree(resp.body());
                String accessToken = tokenJson.path("access_token").asText("");
                if (accessToken.isBlank()) {
                    clearToken();
                    throw new CreatorsApiException(502, "No access_token returned from Amazon OAuth2 endpoint.");
                }
                long expiresIn = tokenJson.path("expires_in").asLong(3600L);
                long ttl = Math.max(10L, expiresIn - TOKEN_EXPIRY_BUFFER_SECONDS);
                this.cachedToken = accessToken;
                this.tokenExpiresAt = Instant.now().plusSeconds(ttl);
                this.cachedConfigSignature = signature;
                return accessToken;
            } catch (CreatorsApiException cae) {
                throw cae;
            } catch (Exception e) {
                clearToken();
                throw new CreatorsApiException(502, "Invalid JSON from Amazon OAuth2 endpoint.");
            }
        }
    }

    public void clearToken() {
        synchronized (tokenLock) {
            this.cachedToken = null;
            this.tokenExpiresAt = Instant.EPOCH;
            this.cachedConfigSignature = "";
        }
    }

    static String resolveTokenEndpoint(String version, String customAuthEndpoint) {
        if (isNonBlank(customAuthEndpoint)) {
            return customAuthEndpoint.trim();
        }
        return switch (version) {
            case "2.1" -> "https://creatorsapi.auth.us-east-1.amazoncognito.com/oauth2/token";
            case "2.2" -> "https://creatorsapi.auth.eu-south-2.amazoncognito.com/oauth2/token";
            case "2.3" -> "https://creatorsapi.auth.us-west-2.amazoncognito.com/oauth2/token";
            case "3.1" -> "https://api.amazon.com/auth/o2/token";
            case "3.2" -> "https://api.amazon.co.uk/auth/o2/token";
            case "3.3" -> "https://api.amazon.co.jp/auth/o2/token";
            default -> throw new IllegalArgumentException(
                    "Unsupported Creators API credential version: " + version
                            + ". Supported versions: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3.");
        };
    }

    private String resolveBaseUrl() {
        String configured = properties.getAffiliate().getAmazonCreatorsBaseUrl();
        String base = isNonBlank(configured) ? configured.trim() : DEFAULT_BASE_URL;
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base;
    }

    private static boolean isLwa(String version) {
        return version != null && version.startsWith("3.");
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new IllegalStateException(
                    "Amazon Creators API is not configured. Set AMAZON_CREATORS_CREDENTIAL_ID and AMAZON_CREATORS_CREDENTIAL_SECRET.");
        }
    }

    private List<CreatorsCatalogItem> parseItemsArray(JsonNode itemsNode) {
        if (!itemsNode.isArray()) return List.of();
        List<CreatorsCatalogItem> out = new ArrayList<>();
        for (JsonNode item : itemsNode) {
            CreatorsCatalogItem parsed = parseItem(item);
            if (parsed != null && isNonBlank(parsed.asin())) {
                out.add(parsed);
            }
        }
        return out;
    }

    private CreatorsCatalogItem parseItem(JsonNode item) {
        String asin = item.path("asin").asText("");
        String parentAsin = item.path("parentASIN").asText("");
        String detailUrl = item.path("detailPageURL").asText("");

        JsonNode info = item.path("itemInfo");
        String title = info.path("title").path("displayValue").asText("");
        String brand = info.path("byLineInfo").path("brand").path("displayValue").asText("");
        String manufacturer = info.path("byLineInfo").path("manufacturer").path("displayValue").asText("");
        if (brand.isBlank()) brand = manufacturer;

        List<String> features = new ArrayList<>();
        JsonNode featureArr = info.path("features").path("displayValues");
        if (featureArr.isArray()) {
            for (JsonNode f : featureArr) {
                String txt = f.asText("").trim();
                if (!txt.isEmpty()) features.add(txt);
            }
        }

        String productGroup = info.path("classifications").path("productGroup").path("displayValue").asText("");
        String binding = info.path("classifications").path("binding").path("displayValue").asText("");

        // ImageType JSON field is 'hiRes' (request resource enum is 'images.primary.highRes').
        JsonNode primaryImg = item.path("images").path("primary");
        String imageUrl = firstNonBlank(
                primaryImg.path("hiRes").path("url").asText(""),
                primaryImg.path("highRes").path("url").asText(""),
                primaryImg.path("large").path("url").asText(""),
                primaryImg.path("medium").path("url").asText(""),
                primaryImg.path("small").path("url").asText("")
        );

        double starRating = item.path("customerReviews").path("starRating").path("value").asDouble(0.0);
        int reviewCount = item.path("customerReviews").path("count").asInt(0);

        // Pick Buy Box winner listing when available, else first listing with a positive price.
        JsonNode listings = item.path("offersV2").path("listings");
        JsonNode chosenListing = null;
        if (listings.isArray()) {
            for (JsonNode listing : listings) {
                double amt = listing.path("price").path("money").path("amount").asDouble(0.0);
                if (amt <= 0) continue;
                boolean buyBox = listing.path("isBuyBoxWinner").asBoolean(false);
                if (buyBox) {
                    chosenListing = listing;
                    break;
                }
                if (chosenListing == null) {
                    chosenListing = listing;
                }
            }
            if (chosenListing == null && !listings.isEmpty()) {
                chosenListing = listings.get(0);
            }
        }

        double price = 0.0;
        double mrp = 0.0;
        String currency = "INR";
        String availability = "";
        String condition = "";
        boolean buyBoxWinner = false;
        String merchantName = "";
        if (chosenListing != null) {
            JsonNode money = chosenListing.path("price").path("money");
            price = money.path("amount").asDouble(0.0);
            currency = firstNonBlank(money.path("currency").asText(""), "INR");
            double basisAmt = chosenListing.path("price").path("savingBasis").path("money").path("amount").asDouble(0.0);
            mrp = basisAmt >= price && basisAmt > 0 ? basisAmt : price;
            availability = chosenListing.path("availability").path("message").asText("");
            condition = chosenListing.path("condition").path("value").asText("");
            buyBoxWinner = chosenListing.path("isBuyBoxWinner").asBoolean(false);
            merchantName = chosenListing.path("merchantInfo").path("name").asText("");
        }

        String browseNodeName = "";
        JsonNode browseNodes = item.path("browseNodeInfo").path("browseNodes");
        if (browseNodes.isArray() && !browseNodes.isEmpty()) {
            JsonNode bn = browseNodes.get(0);
            browseNodeName = firstNonBlank(
                    bn.path("displayName").asText(""),
                    bn.path("contextFreeName").asText("")
            );
        }

        String suggestedCategory = mapToDzoneCategory(productGroup, binding, browseNodeName, title);

        return new CreatorsCatalogItem(
                asin, parentAsin, title, brand, manufacturer,
                features, imageUrl, detailUrl,
                roundMoney(price), roundMoney(mrp), currency,
                availability, condition, buyBoxWinner, merchantName,
                starRating, reviewCount, productGroup, binding, browseNodeName,
                suggestedCategory
        );
    }

    public static String mapToDzoneCategory(String productGroup, String binding, String browseNodeName, String title) {
        String hay = ((productGroup == null ? "" : productGroup) + " "
                + (binding == null ? "" : binding) + " "
                + (browseNodeName == null ? "" : browseNodeName) + " "
                + (title == null ? "" : title)).toLowerCase(Locale.ROOT);

        if (containsAny(hay, "smartphone", "mobile", "iphone", "galaxy s", "oneplus", "redmi", "tablet", "ipad", "cell phone", "wireless")) {
            return "Mobiles & Tablets";
        }
        if (containsAny(hay, "grocery", "pantry", "oil", "rice", "atta", "snacks", "beverage", "tea", "coffee", "gourmet")) {
            return "Groceries & Essentials";
        }
        if (containsAny(hay, "television", "smart tv", "refrigerator", "washing machine", "air conditioner", "microwave", "major appliance")) {
            return "TVs & Appliances";
        }
        if (containsAny(hay, "headphone", "earbud", "earphone", "speaker", "audio", "camera", "laptop", "pc ", "electronics", "ssd", "keyboard", "mouse")) {
            return "Electronics & Audio";
        }
        if (containsAny(hay, "beauty", "skincare", "serum", "shampoo", "cosmetic", "perfume", "makeup", "lotion", "grooming")) {
            return "Beauty & Personal Care";
        }
        if (containsAny(hay, "health", "vitamin", "protein", "supplement", "medical", "thermometer", "glucometer", "wellness")) {
            return "Health & Wellness";
        }
        if (containsAny(hay, "apparel", "shirt", "t-shirt", "saree", "kurta", "jeans", "dress", "shoe", "sneaker", "footwear", "fashion")) {
            return "Apparel & Fashion";
        }
        if (containsAny(hay, "furniture", "sofa", "chair", "mattress", "bedsheet", "curtain", "lamp", "decor")) {
            return "Furniture & Decor";
        }
        if (containsAny(hay, "kitchen", "mixer", "grinder", "cookware", "pressure cooker", "bottle", "air fryer", "home & kitchen")) {
            return "Home & Kitchen";
        }
        if (containsAny(hay, "sport", "fitness", "smartwatch", "watch", "cycle", "bicycle", "dumbbell", "yoga", "treadmill")) {
            return "Sports & Mobility";
        }
        if (containsAny(hay, "toy", "diaper", "baby", "stroller", "puzzle", "lego")) {
            return "Toys & Baby Care";
        }
        if (containsAny(hay, "book", "paperback", "hardcover", "notebook", "pen", "stationery", "automotive", "car care", "helmet")) {
            return "Books, Stationery & Auto";
        }
        return "Electronics & Audio";
    }

    private List<String> parseErrors(JsonNode errorsNode) {
        if (!errorsNode.isArray()) return List.of();
        List<String> out = new ArrayList<>();
        for (JsonNode e : errorsNode) {
            String code = e.path("code").asText("");
            String msg = e.path("message").asText("");
            if (!code.isEmpty() || !msg.isEmpty()) {
                out.add((code.isEmpty() ? "" : code + ": ") + msg);
            }
        }
        return out;
    }

    private String extractErrorMessage(String body) {
        if (!isNonBlank(body)) return "";
        try {
            JsonNode n = objectMapper.readTree(body);
            String msg = firstNonBlank(
                    n.path("message").asText(""),
                    n.path("error_description").asText(""),
                    n.path("error").asText("")
            );
            if (!msg.isEmpty()) return msg.length() > 240 ? msg.substring(0, 240) : msg;
            if (n.path("errors").isArray() && !n.path("errors").isEmpty()) {
                return n.path("errors").get(0).path("message").asText("");
            }
        } catch (Exception ignored) {
            // Fall through to truncated raw body
        }
        String trimmed = body.trim().replaceAll("\\s+", " ");
        return trimmed.length() > 180 ? trimmed.substring(0, 180) : trimmed;
    }

    private static long resolveBackoffMs(HttpResponse<String> resp, int attempt) {
        Optional<String> retryAfter = resp.headers().firstValue("Retry-After");
        if (retryAfter.isPresent()) {
            try {
                long secs = Long.parseLong(retryAfter.get().trim());
                return Math.min(5000L, Math.max(250L, secs * 1000L));
            } catch (NumberFormatException ignored) {
            }
        }
        return attempt == 1 ? 400L : 1000L;
    }

    private static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }

    private static String urlEncode(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }

    private static double roundMoney(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static boolean isNonBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String safeTrim(String s) {
        return s == null ? "" : s.trim();
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (isNonBlank(v)) return v.trim();
        }
        return "";
    }

    public static class CreatorsApiException extends RuntimeException {
        private final int statusCode;

        public CreatorsApiException(int statusCode, String message) {
            super(message);
            this.statusCode = statusCode;
        }

        public int getStatusCode() {
            return statusCode;
        }
    }
}
