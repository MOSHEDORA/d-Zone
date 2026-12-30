package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.DeliveryDispatchEntity;
import com.dzone.app.model.GeoBroadcastEntity;
import com.dzone.app.model.SellerStoreEntity;
import com.dzone.app.model.VendorLocationEntity;
import com.dzone.app.repository.DeliveryDispatchRepository;
import com.dzone.app.repository.GeoBroadcastRepository;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@Service
public class GeoDispatchService {

    private final java.util.concurrent.ConcurrentHashMap<String, Map<String, Object>> locateCache =
            new java.util.concurrent.ConcurrentHashMap<>();
    private final java.util.concurrent.ConcurrentHashMap<String, Map<String, Object>> routeCache =
            new java.util.concurrent.ConcurrentHashMap<>();

    private static final Map<String, double[]> INDIAN_CITY_COORDS = Map.ofEntries(
            Map.entry("bengaluru", new double[]{12.9716, 77.5946}),
            Map.entry("bangalore", new double[]{12.9716, 77.5946}),
            Map.entry("mumbai", new double[]{19.0760, 72.8777}),
            Map.entry("delhi", new double[]{28.6139, 77.2090}),
            Map.entry("new delhi", new double[]{28.6139, 77.2090}),
            Map.entry("hyderabad", new double[]{17.3850, 78.4867}),
            Map.entry("chennai", new double[]{13.0827, 80.2707}),
            Map.entry("kolkata", new double[]{22.5726, 88.3639}),
            Map.entry("pune", new double[]{18.5204, 73.8567}),
            Map.entry("ahmedabad", new double[]{23.0225, 72.5714}),
            Map.entry("jaipur", new double[]{26.9124, 75.7873}),
            Map.entry("surat", new double[]{21.1702, 72.8311}),
            Map.entry("lucknow", new double[]{26.8467, 80.9462}),
            Map.entry("kochi", new double[]{9.9312, 76.2673}),
            Map.entry("visakhapatnam", new double[]{17.6868, 83.2185}),
            Map.entry("vizag", new double[]{17.6868, 83.2185}),
            Map.entry("kakinada", new double[]{16.9891, 82.2475}),
            Map.entry("rajahmundry", new double[]{17.0005, 81.8040}),
            Map.entry("vijayawada", new double[]{16.5062, 80.6480}),
            Map.entry("guntur", new double[]{16.3067, 80.4365}),
            Map.entry("tirupati", new double[]{13.6288, 79.4192}),
            Map.entry("warangal", new double[]{17.9689, 79.5941}),
            Map.entry("mysuru", new double[]{12.2958, 76.6394}),
            Map.entry("mysore", new double[]{12.2958, 76.6394}),
            Map.entry("mangaluru", new double[]{12.9141, 74.8560}),
            Map.entry("coimbatore", new double[]{11.0168, 76.9558}),
            Map.entry("madurai", new double[]{9.9252, 78.1198}),
            Map.entry("indore", new double[]{22.7196, 75.8577}),
            Map.entry("chandigarh", new double[]{30.7333, 76.7794}),
            Map.entry("gurugram", new double[]{28.4595, 77.0266}),
            Map.entry("noida", new double[]{28.5355, 77.3910})
    );

    private final VendorLocationRepository locationRepo;
    private final GeoBroadcastRepository broadcastRepo;
    private final DeliveryDispatchRepository dispatchRepo;
    private final SellerStoreRepository sellerRepo;
    private final RealtimeEventService sse;
    private final AppProperties properties;
    private final AuthHelper authHelper;

    public GeoDispatchService(
            VendorLocationRepository locationRepo,
            GeoBroadcastRepository broadcastRepo,
            DeliveryDispatchRepository dispatchRepo,
            SellerStoreRepository sellerRepo,
            RealtimeEventService sse,
            AppProperties properties,
            AuthHelper authHelper
    ) {
        this.locationRepo = locationRepo;
        this.broadcastRepo = broadcastRepo;
        this.dispatchRepo = dispatchRepo;
        this.sellerRepo = sellerRepo;
        this.sse = sse;
        this.properties = properties;
        this.authHelper = authHelper;
    }

    public static String normalizeCityName(String city) {
        if (city == null) return "";
        String c = city.trim().toLowerCase().replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim();
        if (c.equals("bangalore")) return "bengaluru";
        if (c.equals("vizag")) return "visakhapatnam";
        if (c.equals("mysore")) return "mysuru";
        if (c.equals("new delhi")) return "delhi";
        if (c.equals("gurgaon")) return "gurugram";
        if (c.equals("bombay")) return "mumbai";
        if (c.equals("madras")) return "chennai";
        if (c.equals("calcutta")) return "kolkata";
        return c;
    }

    public String classifyDeliveryMode(
            String pickupCity,
            String shippingCity,
            double pickupLat,
            double pickupLng,
            double dropLat,
            double dropLng
    ) {
        double maxLocalKm = Math.max(10.0, properties.getLogistics().getLocalMaxDistanceKm());
        double distKm = (Math.abs(pickupLat) > 0.001 && Math.abs(dropLat) > 0.001)
                ? ServiceMarketplaceService.haversineKm(pickupLat, pickupLng, dropLat, dropLng)
                : 0.0;
        if (distKm > maxLocalKm) {
            return "intercity_hub";
        }
        String pNorm = normalizeCityName(pickupCity);
        String dNorm = normalizeCityName(shippingCity);
        if (!pNorm.isBlank() && !dNorm.isBlank() && !pNorm.equals(dNorm) && (distKm <= 0.1 || distKm > 20.0)) {
            return "intercity_hub";
        }
        return "local";
    }

    public Map<String, Object> getPublicMapConfig() {
        String key = properties.getGeo().getGeoapifyApiKey();
        String safeKey = key == null ? "" : key.trim();
        Map<String, Object> cfg = new LinkedHashMap<>();
        cfg.put("provider", "geoapify");
        cfg.put("configured", !safeKey.isBlank());
        cfg.put("geoapifyApiKey", safeKey);
        cfg.put("geoapifyTileTemplate", safeKey.isBlank()
                ? ""
                : "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=" + safeKey);
        return cfg;
    }

    public Map<String, Object> locate(String city, String postalCode, String areaName) {
        return locate(city, postalCode, areaName, null);
    }

    private static String firstNonBlank(com.fasterxml.jackson.databind.JsonNode node, String... fields) {
        if (node == null || node.isMissingNode() || node.isNull()) return "";
        for (String f : fields) {
            com.fasterxml.jackson.databind.JsonNode child = node.path(f);
            if (!child.isMissingNode() && !child.isNull()) {
                String val = child.asText("").trim();
                if (!val.isBlank()) return val;
            }
        }
        return "";
    }

    private static String cleanPostalDigits(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("\\D", "").trim();
    }

    private static int scoreGeocodeCandidate(
            String candCity,
            String candPin,
            String candFormatted,
            double candLat,
            double candLng,
            String reqCity,
            String reqPin,
            String reqArea
    ) {
        int score = 0;
        String cPinDigits = cleanPostalDigits(candPin);
        String rPinDigits = cleanPostalDigits(reqPin);
        String fmtLower = candFormatted == null ? "" : candFormatted.toLowerCase();
        String cCityNorm = normalizeCityName(candCity);
        String rCityNorm = normalizeCityName(reqCity);

        if (!rPinDigits.isBlank() && !cPinDigits.isBlank()) {
            if (rPinDigits.length() == 6 && rPinDigits.equals(cPinDigits)) score += 120;
            else if (rPinDigits.length() >= 3 && cPinDigits.startsWith(rPinDigits.substring(0, 3))) score += 45;
            else score -= 35;
        }
        if (!rCityNorm.isBlank()) {
            if (!cCityNorm.isBlank() && cCityNorm.equals(rCityNorm)) {
                score += 80;
            } else if (fmtLower.contains(rCityNorm) || fmtLower.contains(reqCity.trim().toLowerCase())) {
                score += 55;
            } else if (INDIAN_CITY_COORDS.containsKey(rCityNorm)) {
                double[] ref = INDIAN_CITY_COORDS.get(rCityNorm);
                double km = ServiceMarketplaceService.haversineKm(candLat, candLng, ref[0], ref[1]);
                if (km <= 25.0) score += 35;
                else if (km > 60.0) score -= 120;
            }
        }
        if (reqArea != null && !reqArea.isBlank() && fmtLower.contains(reqArea.trim().toLowerCase())) {
            score += 30;
        }
        return score;
    }

    private boolean isWithinKnownCityRadius(double lat, double lng, String city, double maxKm) {
        String norm = normalizeCityName(city);
        if (norm.isBlank() || !INDIAN_CITY_COORDS.containsKey(norm)) return true;
        double[] ref = INDIAN_CITY_COORDS.get(norm);
        return ServiceMarketplaceService.haversineKm(lat, lng, ref[0], ref[1]) <= maxKm;
    }

    private com.fasterxml.jackson.databind.JsonNode fetchJson(String urlStr, int timeoutMs) {
        try {
            java.net.HttpURLConnection http = (java.net.HttpURLConnection) new java.net.URL(urlStr).openConnection();
            http.setRequestProperty("Accept", "application/json");
            http.setRequestProperty("User-Agent", "DZoneMarketplace/1.0");
            http.setConnectTimeout(timeoutMs);
            http.setReadTimeout(timeoutMs);
            try {
                if (http.getResponseCode() == 200) {
                    return new com.fasterxml.jackson.databind.ObjectMapper().readTree(http.getInputStream());
                }
            } finally {
                http.disconnect();
            }
        } catch (Exception ignored) {}
        return null;
    }

    private Map<String, String> lookupIndiaPostPincode(String pin) {
        String cleanPin = cleanPostalDigits(pin);
        if (cleanPin.length() != 6) return null;
        var root = fetchJson("https://api.postalpincode.in/pincode/" + cleanPin, 4000);
        if (root != null && root.isArray() && root.size() > 0) {
            var first = root.get(0);
            if ("Success".equalsIgnoreCase(first.path("Status").asText(""))) {
                var offices = first.path("PostOffice");
                if (offices.isArray() && offices.size() > 0) {
                    var po = offices.get(0);
                    String name = firstNonBlank(po, "Name");
                    String block = firstNonBlank(po, "Block");
                    String district = firstNonBlank(po, "District");
                    String state = firstNonBlank(po, "State");
                    Map<String, String> info = new LinkedHashMap<>();
                    info.put("areaName", !block.isBlank() && !"NA".equalsIgnoreCase(block) ? block : name);
                    info.put("city", district);
                    info.put("state", state);
                    info.put("postalCode", cleanPin);
                    return info;
                }
            }
        }
        return null;
    }

    public Map<String, Object> locate(String city, String postalCode, String areaName, String addressText) {
        String reqCity = city == null ? "" : city.trim();
        String parsedPin = cleanPostalDigits(postalCode);
        String reqPin = !parsedPin.isBlank() ? parsedPin : (postalCode == null ? "" : postalCode.trim());
        String reqArea = areaName == null ? "" : areaName.trim();
        String reqAddr = addressText == null ? "" : addressText.trim();

        List<String> parts = new ArrayList<>();
        if (!reqAddr.isBlank()) parts.add(reqAddr);
        if (!reqArea.isBlank()) parts.add(reqArea);
        if (!reqCity.isBlank() && parts.stream().noneMatch(p -> p.toLowerCase().contains(reqCity.toLowerCase()))) {
            parts.add(reqCity);
        }
        if (!reqPin.isBlank() && parts.stream().noneMatch(p -> p.contains(reqPin))) {
            parts.add(reqPin);
        }
        String queryStr = String.join(", ", parts);
        String cacheKey = "v2|" + (reqAddr + "|" + reqArea + "|" + reqCity + "|" + reqPin).toLowerCase();
        if (!queryStr.isBlank()) {
            Map<String, Object> cached = locateCache.get(cacheKey);
            if (cached != null) return cached;
        }

        // If user provided a 6-digit Indian PIN code, fetch authoritative India Post locality/district first for better accuracy & fallback.
        Map<String, String> indiaPostInfo = reqPin.length() == 6 ? lookupIndiaPostPincode(reqPin) : null;
        String effectiveCity = !reqCity.isBlank() ? reqCity : (indiaPostInfo != null ? indiaPostInfo.getOrDefault("city", "") : "");
        String effectiveArea = !reqArea.isBlank() ? reqArea : (indiaPostInfo != null ? indiaPostInfo.getOrDefault("areaName", "") : "");

        Map<String, Object> bestMatch = null;
        int bestScore = Integer.MIN_VALUE;

        // 1. Google Maps Geocoding first if API key is configured (most accurate for Indian streets & PIN codes)
        String googleKey = properties.getGeo().getGoogleMapsApiKey();
        if (googleKey != null && !googleKey.isBlank() && !queryStr.isBlank()) {
            String url = "https://maps.googleapis.com/maps/api/geocode/json?address="
                    + java.net.URLEncoder.encode(queryStr, java.nio.charset.StandardCharsets.UTF_8)
                    + "&components=country:IN"
                    + (reqPin.length() == 6 ? "%7Cpostal_code:" + reqPin : "")
                    + "&language=en&region=in&key="
                    + java.net.URLEncoder.encode(googleKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
            var json = fetchJson(url, 4500);
            if (json != null && "OK".equals(json.path("status").asText()) && json.path("results").isArray() && json.path("results").size() > 0) {
                var first = json.path("results").get(0);
                double gLat = first.path("geometry").path("location").path("lat").asDouble();
                double gLng = first.path("geometry").path("location").path("lng").asDouble();
                String formatted = firstNonBlank(first, "formatted_address");
                String gCity = effectiveCity;
                String gPin = reqPin;
                String gArea = effectiveArea;
                for (var comp : first.path("address_components")) {
                    String typesStr = comp.path("types").toString();
                    String val = comp.path("long_name").asText("").trim();
                    if (typesStr.contains("\"postal_code\"") && !val.isBlank()) gPin = val;
                    else if (typesStr.contains("\"locality\"") && !val.isBlank()) gCity = val;
                    else if ((typesStr.contains("\"sublocality\"") || typesStr.contains("\"neighborhood\"")) && !val.isBlank() && gArea.isBlank()) gArea = val;
                }
                if ((Math.abs(gLat) > 0.001 || Math.abs(gLng) > 0.001) && isWithinKnownCityRadius(gLat, gLng, effectiveCity, 65.0)) {
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("lat", gLat);
                    out.put("lng", gLng);
                    out.put("city", gCity.isBlank() ? "India" : gCity);
                    out.put("postalCode", gPin);
                    out.put("areaName", gArea);
                    out.put("formattedAddress", formatted);
                    out.put("source", "google_maps");
                    out.put("label", formatted.isBlank() ? gCity : formatted);
                    locateCache.put(cacheKey, out);
                    return out;
                }
            }
        }

        // 2. Geoapify Forward Geocoding restricted to India with multi-candidate scoring
        String geoapifyKey = properties.getGeo().getGeoapifyApiKey();
        if (geoapifyKey != null && !geoapifyKey.isBlank() && !queryStr.isBlank()) {
            List<String> queriesToTry = new ArrayList<>();
            queriesToTry.add(queryStr);
            if (indiaPostInfo != null) {
                String ipQuery = String.join(", ",
                        indiaPostInfo.getOrDefault("areaName", ""),
                        indiaPostInfo.getOrDefault("city", ""),
                        indiaPostInfo.getOrDefault("state", ""),
                        reqPin,
                        "India").replaceAll("(,\\s*)+", ", ").replaceAll("^,\\s*", "");
                if (!ipQuery.isBlank() && !ipQuery.equalsIgnoreCase(queryStr)) queriesToTry.add(ipQuery);
            } else if (!effectiveCity.isBlank() && !reqAddr.isBlank()) {
                queriesToTry.add(String.join(", ", effectiveArea, effectiveCity, reqPin, "India").replaceAll("(,\\s*)+", ", ").replaceAll("^,\\s*", ""));
            }

            for (String candidateQuery : queriesToTry) {
                String urlStr = "https://api.geoapify.com/v1/geocode/search?text="
                        + java.net.URLEncoder.encode(candidateQuery, java.nio.charset.StandardCharsets.UTF_8)
                        + "&filter=countrycode:in&lang=en&limit=5&apiKey="
                        + java.net.URLEncoder.encode(geoapifyKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
                var json = fetchJson(urlStr, 4500);
                var features = json != null ? json.path("features") : null;
                if (features != null && features.isArray()) {
                    for (var feat : features) {
                        var props = feat.path("properties");
                        var coordsNode = feat.path("geometry").path("coordinates");
                        double gLng = coordsNode.size() >= 2 ? coordsNode.get(0).asDouble() : props.path("lon").asDouble();
                        double gLat = coordsNode.size() >= 2 ? coordsNode.get(1).asDouble() : props.path("lat").asDouble();
                        if (Math.abs(gLat) <= 0.001 && Math.abs(gLng) <= 0.001) continue;

                        String resolvedCity = firstNonBlank(props, "city", "town", "village", "state_district", "county");
                        if (resolvedCity.isBlank()) resolvedCity = effectiveCity;
                        String resolvedPin = firstNonBlank(props, "postcode");
                        if (resolvedPin.isBlank()) resolvedPin = reqPin;
                        String resolvedArea = firstNonBlank(props, "suburb", "neighbourhood", "district", "quarter", "street");
                        if (resolvedArea.isBlank()) resolvedArea = effectiveArea;
                        String formatted = firstNonBlank(props, "formatted");
                        if (formatted.isBlank()) formatted = candidateQuery;

                        int score = scoreGeocodeCandidate(resolvedCity, resolvedPin, formatted, gLat, gLng, effectiveCity, reqPin, effectiveArea);
                        if (score > bestScore && score >= 0) {
                            bestScore = score;
                            Map<String, Object> out = new LinkedHashMap<>();
                            out.put("lat", gLat);
                            out.put("lng", gLng);
                            out.put("city", resolvedCity.isBlank() ? "India" : resolvedCity);
                            out.put("postalCode", resolvedPin);
                            out.put("areaName", resolvedArea);
                            out.put("formattedAddress", formatted);
                            out.put("source", "geoapify");
                            out.put("label", formatted);
                            bestMatch = out;
                        }
                    }
                }
                if (bestScore >= 80) break;
            }
            if (bestMatch != null) {
                locateCache.put(cacheKey, bestMatch);
                return bestMatch;
            }
        }

        // 3. Fallback: OpenStreetMap Nominatim restricted to India with candidate scoring
        if (!queryStr.isBlank()) {
            String nomQuery = indiaPostInfo != null && !effectiveCity.isBlank()
                    ? String.join(", ", effectiveArea, effectiveCity, reqPin, "India")
                    : queryStr;
            String nomUrl = "https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&accept-language=en&limit=5&q="
                    + java.net.URLEncoder.encode(nomQuery, java.nio.charset.StandardCharsets.UTF_8);
            var arr = fetchJson(nomUrl, 4500);
            if (arr != null && arr.isArray()) {
                for (var item : arr) {
                    double nLat = item.path("lat").asDouble(0.0);
                    double nLng = item.path("lon").asDouble(0.0);
                    if (Math.abs(nLat) <= 0.001 && Math.abs(nLng) <= 0.001) continue;
                    var addr = item.path("address");
                    String nCity = firstNonBlank(addr, "city", "town", "village", "state_district", "county");
                    if (nCity.isBlank()) nCity = effectiveCity;
                    String nPin = firstNonBlank(addr, "postcode");
                    if (nPin.isBlank()) nPin = reqPin;
                    String nArea = firstNonBlank(addr, "suburb", "neighbourhood", "quarter", "road");
                    if (nArea.isBlank()) nArea = effectiveArea;
                    String formatted = firstNonBlank(item, "display_name");
                    int score = scoreGeocodeCandidate(nCity, nPin, formatted, nLat, nLng, effectiveCity, reqPin, effectiveArea);
                    if (score > bestScore && score >= 0) {
                        bestScore = score;
                        Map<String, Object> out = new LinkedHashMap<>();
                        out.put("lat", nLat);
                        out.put("lng", nLng);
                        out.put("city", nCity.isBlank() ? "India" : nCity);
                        out.put("postalCode", nPin);
                        out.put("areaName", nArea);
                        out.put("formattedAddress", formatted);
                        out.put("source", "nominatim");
                        out.put("label", formatted.isBlank() ? nCity : formatted);
                        bestMatch = out;
                    }
                }
            }
            if (bestMatch != null) {
                locateCache.put(cacheKey, bestMatch);
                return bestMatch;
            }
        }

        // 4. Known Indian city center fallback (using India Post city if PIN matched)
        String key = normalizeCityName(effectiveCity);
        boolean knownCity = !key.isBlank() && INDIAN_CITY_COORDS.containsKey(key);
        double[] coords = knownCity ? INDIAN_CITY_COORDS.get(key) : new double[]{12.9716, 77.5946};
        String resolvedCity = effectiveCity.isBlank() ? "Bengaluru" : effectiveCity;
        String resolvedPin = !reqPin.isBlank() ? reqPin : (effectiveCity.isBlank() ? "560001" : "");
        String resolvedArea = effectiveArea.isBlank() ? resolvedCity : effectiveArea;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("lat", coords[0]);
        out.put("lng", coords[1]);
        out.put("city", resolvedCity);
        out.put("postalCode", resolvedPin);
        out.put("areaName", resolvedArea);
        out.put("formattedAddress", resolvedPin.isBlank() ? (resolvedArea + ", " + resolvedCity) : (resolvedArea + ", " + resolvedCity + " - " + resolvedPin));
        out.put("source", knownCity ? (indiaPostInfo != null ? "pin_lookup" : "city_lookup") : "unverified_fallback");
        out.put("label", resolvedCity);
        return out;
    }

    public static final double QUICK_DELIVERY_MAX_KM = 20.0;

    public Map<String, Object> evaluateQuickDeliveryEligibility(
            String sellerCity,
            String sellerPin,
            double sellerLat,
            double sellerLng,
            String buyerCity,
            String buyerPin,
            double buyerLat,
            double buyerLng
    ) {
        String sPin = cleanPostalDigits(sellerPin);
        String bPin = cleanPostalDigits(buyerPin);
        String sCityNorm = normalizeCityName(sellerCity);
        String bCityNorm = normalizeCityName(buyerCity);

        double sLat = sellerLat;
        double sLng = sellerLng;
        boolean sVerified = Math.abs(sLat) > 0.001 && Math.abs(sLng) > 0.001;
        String resolvedSellerCity = sellerCity == null ? "" : sellerCity.trim();
        if (!sVerified && (!sPin.isBlank() || !resolvedSellerCity.isBlank())) {
            Map<String, Object> sLoc = locate(resolvedSellerCity, sPin, "");
            String src = String.valueOf(sLoc.getOrDefault("source", ""));
            if (!"unverified_fallback".equals(src)) {
                sLat = toDouble(sLoc.get("lat"));
                sLng = toDouble(sLoc.get("lng"));
                sVerified = Math.abs(sLat) > 0.001 && Math.abs(sLng) > 0.001;
                if (resolvedSellerCity.isBlank()) {
                    resolvedSellerCity = String.valueOf(sLoc.getOrDefault("city", ""));
                    sCityNorm = normalizeCityName(resolvedSellerCity);
                }
            }
        }

        double bLat = buyerLat;
        double bLng = buyerLng;
        boolean bVerified = Math.abs(bLat) > 0.001 && Math.abs(bLng) > 0.001;
        String resolvedBuyerCity = buyerCity == null ? "" : buyerCity.trim();
        if (!bVerified && (!bPin.isBlank() || !resolvedBuyerCity.isBlank())) {
            Map<String, Object> bLoc = locate(resolvedBuyerCity, bPin, "");
            String src = String.valueOf(bLoc.getOrDefault("source", ""));
            if (!"unverified_fallback".equals(src)) {
                bLat = toDouble(bLoc.get("lat"));
                bLng = toDouble(bLoc.get("lng"));
                bVerified = Math.abs(bLat) > 0.001 && Math.abs(bLng) > 0.001;
                if (resolvedBuyerCity.isBlank()) {
                    resolvedBuyerCity = String.valueOf(bLoc.getOrDefault("city", ""));
                    bCityNorm = normalizeCityName(resolvedBuyerCity);
                }
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("maxKm", QUICK_DELIVERY_MAX_KM);
        out.put("sellerPin", sPin);
        out.put("buyerPin", bPin);
        out.put("sellerCity", resolvedSellerCity);
        out.put("buyerCity", resolvedBuyerCity);

        // Priority 1: Exact Haversine distance when both sides have verified coordinates
        if (sVerified && bVerified) {
            double km = Math.round(ServiceMarketplaceService.haversineKm(sLat, sLng, bLat, bLng) * 10.0) / 10.0;
            out.put("distanceKm", km);
            boolean eligible = km <= QUICK_DELIVERY_MAX_KM;
            out.put("eligible", eligible);
            out.put("reason", eligible
                    ? "Quick Delivery available (~" + km + " km away, within " + (int) QUICK_DELIVERY_MAX_KM + " km range)."
                    : "Quick Delivery is only available within " + (int) QUICK_DELIVERY_MAX_KM + " km of the seller. "
                            + (sPin.isBlank() ? resolvedSellerCity : "PIN " + sPin)
                            + " to "
                            + (bPin.isBlank() ? resolvedBuyerCity : "PIN " + bPin)
                            + " is ~" + Math.round(km) + " km away. Please choose Normal Delivery.");
            return out;
        }

        // Priority 2: 6-digit Indian pincode prefix check (same 3-digit hub area only)
        if (sPin.length() == 6 && bPin.length() == 6) {
            boolean sameArea = sPin.substring(0, 3).equals(bPin.substring(0, 3));
            out.put("eligible", sameArea);
            out.put("distanceKm", -1.0);
            out.put("reason", sameArea
                    ? "Quick Delivery available within same PIN zone (" + sPin + " → " + bPin + ")."
                    : "Quick Delivery is only available within " + (int) QUICK_DELIVERY_MAX_KM + " km of the seller. PIN "
                            + sPin + " and PIN " + bPin + " are in different delivery zones. Please choose Normal Delivery.");
            return out;
        }

        // Priority 3: Same normalized city when pincodes/coords are absent
        if (!sCityNorm.isBlank() && !bCityNorm.isBlank()) {
            boolean sameCity = sCityNorm.equals(bCityNorm);
            out.put("eligible", sameCity);
            out.put("distanceKm", -1.0);
            out.put("reason", sameCity
                    ? "Quick Delivery available in " + resolvedBuyerCity + "."
                    : "Quick Delivery is only available within " + (int) QUICK_DELIVERY_MAX_KM + " km of the seller ("
                            + resolvedSellerCity + " to " + resolvedBuyerCity + " requires Normal Delivery).");
            return out;
        }

        out.put("eligible", false);
        out.put("distanceKm", -1.0);
        out.put("reason", "Unable to verify Quick Delivery distance. Please enter your 6-digit PIN code or select Normal Delivery.");
        return out;
    }

    private static double toDouble(Object v) {
        if (v instanceof Number n) return n.doubleValue();
        try {
            return v == null ? 0.0 : Double.parseDouble(String.valueOf(v));
        } catch (Exception e) {
            return 0.0;
        }
    }

    public Map<String, Object> reverseGeocode(double lat, double lng) {
        String resolvedCity = "";
        String resolvedPin = "";
        String resolvedArea = "";
        String resolvedFormatted = "";
        String resolvedSource = "";

        // 1. Google Maps Reverse Geocoding if API key is configured
        String googleKey = properties.getGeo().getGoogleMapsApiKey();
        if (googleKey != null && !googleKey.isBlank()) {
            String url = "https://maps.googleapis.com/maps/api/geocode/json?latlng=" + lat + "," + lng
                    + "&language=en&key=" + java.net.URLEncoder.encode(googleKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
            var json = fetchJson(url, 4500);
            if (json != null && "OK".equals(json.path("status").asText()) && json.path("results").isArray() && json.path("results").size() > 0) {
                var first = json.path("results").get(0);
                resolvedFormatted = firstNonBlank(first, "formatted_address");
                for (var comp : first.path("address_components")) {
                    String typesStr = comp.path("types").toString();
                    String val = comp.path("long_name").asText("").trim();
                    if (typesStr.contains("\"postal_code\"") && !val.isBlank()) resolvedPin = val;
                    else if (typesStr.contains("\"locality\"") && !val.isBlank() && resolvedCity.isBlank()) resolvedCity = val;
                    else if (typesStr.contains("\"administrative_area_level_2\"") && !val.isBlank() && resolvedCity.isBlank()) resolvedCity = val;
                    else if ((typesStr.contains("\"sublocality_level_1\"") || typesStr.contains("\"sublocality\"") || typesStr.contains("\"neighborhood\"")) && !val.isBlank() && resolvedArea.isBlank()) resolvedArea = val;
                }
                if (!resolvedCity.isBlank() || !resolvedPin.isBlank()) {
                    resolvedSource = "google_maps";
                }
            }
        }

        // 2. Geoapify Reverse Geocoding with proper non-blank field fallback & language=en
        if (resolvedSource.isBlank()) {
            String geoapifyKey = properties.getGeo().getGeoapifyApiKey();
            if (geoapifyKey != null && !geoapifyKey.isBlank()) {
                String urlStr = "https://api.geoapify.com/v1/geocode/reverse?lat=" + lat
                        + "&lon=" + lng
                        + "&lang=en&limit=1&apiKey="
                        + java.net.URLEncoder.encode(geoapifyKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
                var json = fetchJson(urlStr, 4500);
                var features = json != null ? json.path("features") : null;
                if (features != null && features.isArray() && features.size() > 0) {
                    var props = features.get(0).path("properties");
                    resolvedCity = firstNonBlank(props, "city", "town", "village", "state_district", "county");
                    resolvedPin = firstNonBlank(props, "postcode");
                    resolvedArea = firstNonBlank(props, "suburb", "neighbourhood", "quarter", "district", "street", "name");
                    resolvedFormatted = firstNonBlank(props, "formatted");
                    if (!resolvedCity.isBlank() || !resolvedPin.isBlank() || !resolvedFormatted.isBlank()) {
                        resolvedSource = "geoapify";
                    }
                }
            }
        }

        // 3. Nominatim zoom=18 Reverse Geocoding (also enriches missing 6-digit PIN from Geoapify!)
        if (resolvedSource.isBlank() || cleanPostalDigits(resolvedPin).length() != 6 || resolvedArea.isBlank()) {
            String url = "https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&zoom=18&accept-language=en&lat="
                    + lat + "&lon=" + lng;
            var json = fetchJson(url, 4500);
            if (json != null && !json.path("address").isMissingNode()) {
                var addr = json.path("address");
                String nCity = firstNonBlank(addr, "city", "town", "village", "municipality", "state_district", "county");
                String nPin = firstNonBlank(addr, "postcode");
                String nArea = firstNonBlank(addr, "suburb", "neighbourhood", "quarter", "residential", "road", "hamlet");
                String nFormatted = firstNonBlank(json, "display_name");
                if (resolvedCity.isBlank() && !nCity.isBlank()) resolvedCity = nCity;
                if (cleanPostalDigits(resolvedPin).length() != 6 && !nPin.isBlank()) resolvedPin = nPin;
                if (resolvedArea.isBlank() && !nArea.isBlank()) resolvedArea = nArea;
                if (resolvedFormatted.isBlank() && !nFormatted.isBlank()) resolvedFormatted = nFormatted;
                if (resolvedSource.isBlank() && (!resolvedCity.isBlank() || !resolvedPin.isBlank())) {
                    resolvedSource = "nominatim";
                }
            }
        }

        if (!resolvedSource.isBlank()) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("city", resolvedCity);
            out.put("postalCode", cleanPostalDigits(resolvedPin).length() == 6 ? cleanPostalDigits(resolvedPin) : resolvedPin);
            out.put("areaName", resolvedArea);
            out.put("formattedAddress", resolvedFormatted);
            out.put("source", resolvedSource);
            return out;
        }

        String bestCity = "Bengaluru";
        double bestDist = Double.MAX_VALUE;
        for (Map.Entry<String, double[]> e : INDIAN_CITY_COORDS.entrySet()) {
            double d = ServiceMarketplaceService.haversineKm(lat, lng, e.getValue()[0], e.getValue()[1]);
            if (d < bestDist) {
                bestDist = d;
                bestCity = Character.toUpperCase(e.getKey().charAt(0)) + e.getKey().substring(1);
            }
        }
        return Map.of(
                "city", bestCity,
                "postalCode", "",
                "areaName", "",
                "formattedAddress", bestCity + ", India",
                "source", "city_lookup"
        );
    }

    public VendorLocationEntity upsertVendorLocation(AuthUserPrincipal principal, Map<String, Object> body) {
        String vendorType = "seller".equals(str(body.get("vendorType"))) ? "seller" : "service_provider";
        String id = principal.uid() + ":" + vendorType;
        VendorLocationEntity loc = locationRepo.findById(id).orElseGet(() -> {
            VendorLocationEntity e = new VendorLocationEntity();
            e.setId(id);
            e.setVendorId(principal.uid());
            e.setVendorType(vendorType);
            return e;
        });

        String city = strOr(body.get("city"), "Bengaluru");
        double lat = num(body.get("lat"), 0);
        double lng = num(body.get("lng"), 0);
        boolean hasCoords = Boolean.TRUE.equals(body.get("hasCoords")) || Math.abs(lat) > 0.001;
        if (!hasCoords) {
            Map<String, Object> resolved = locate(city, str(body.get("postalCode")), str(body.get("areaName")));
            lat = ((Number) resolved.get("lat")).doubleValue();
            lng = ((Number) resolved.get("lng")).doubleValue();
            hasCoords = true;
            loc.setCoordsSource("city_lookup");
        } else {
            loc.setCoordsSource("gps");
        }

        loc.setBusinessName(strOr(body.get("businessName"), "D-Zone Partner"));
        loc.setOwnerName(strOr(body.get("ownerName"), principal.displayName()));
        loc.setCity(city);
        loc.setAreaName(strOr(body.get("areaName"), city));
        loc.setPostalCode(str(body.get("postalCode")));
        loc.setLat(lat);
        loc.setLng(lng);
        loc.setHasCoords(hasCoords);
        int requestedRadius = Math.max(5, Math.min(120, intVal(body.get("baseRadiusKm"), 15)));
        if (body.get("categories") instanceof List<?> cats) {
            List<String> catList = new ArrayList<>(cats.stream().map(String::valueOf).toList());
            loc.setCategories(catList);
            boolean allHyperlocal = "seller".equals(vendorType)
                    && !catList.isEmpty()
                    && catList.stream().allMatch(c -> isHyperlocalCategoryOrRef(c, ""));
            if (allHyperlocal) {
                requestedRadius = Math.min(20, requestedRadius);
            }
        }
        loc.setBaseRadiusKm(requestedRadius);
        String kycRole = "seller".equals(vendorType) ? "seller" : "service_supplier";
        if (!authHelper.isVerifiedVendor(principal.uid(), kycRole)) {
            loc.setIsOnline(false);
        } else if (body.containsKey("isOnline")) {
            loc.setIsOnline(Boolean.TRUE.equals(body.get("isOnline")));
        }
        VendorLocationEntity saved = locationRepo.save(loc);
        if (saved.getIsOnline() && authHelper.isVerifiedVendor(principal.uid(), kycRole)) {
            if ("service_provider".equals(vendorType)) {
                ensureDeliveryBroadcastsForPendingDispatches();
            }
            backfillOpenBroadcastsForVendor(principal.uid(), vendorType);
        }
        sse.publish("geo", null);
        return saved;
    }

    public static boolean isHyperlocalCategoryOrRef(String category, String refNumber) {
        String ref = refNumber == null ? "" : refNumber.trim().toUpperCase();
        if (ref.startsWith("KRN-") || ref.startsWith("FOD-") || ref.startsWith("MED-")) {
            return true;
        }
        String c = category == null ? "" : category.trim().toLowerCase();
        return c.equals("groceries & essentials")
                || c.equals("food & restaurants")
                || c.equals("health & wellness")
                || c.contains("kirana")
                || c.contains("grocer")
                || c.contains("food")
                || c.contains("restaurant")
                || c.contains("medicine")
                || c.contains("pharmacy");
    }

    private List<Integer> resolveRingsFor(String category, String refNumber, String broadcastType) {
        if (isHyperlocalCategoryOrRef(category, refNumber)) {
            return List.of(2, 5, 10, 20);
        }
        if ("service".equalsIgnoreCase(broadcastType) || "delivery".equalsIgnoreCase(broadcastType)) {
            return List.of(3, 7, 12, 20);
        }
        return properties.getGeo().getRingsList();
    }

    public Map<String, Object> nearbyPreview(String type, String category, String city, String postalCode, Double lat, Double lng) {
        double rLat = lat != null && Math.abs(lat) > 0.001 ? lat : ((Number) locate(city, postalCode, "").get("lat")).doubleValue();
        double rLng = lng != null && Math.abs(lng) > 0.001 ? lng : ((Number) locate(city, postalCode, "").get("lng")).doubleValue();
        String vendorType = "order".equalsIgnoreCase(type) ? "seller" : "service_provider";

        boolean hyperlocalOnly = isHyperlocalCategoryOrRef(category, "");
        List<VendorLocationEntity> online = locationRepo.findByVendorTypeAndIsOnlineTrue(vendorType);
        List<Integer> rings = resolveRingsFor(category, "", "order".equalsIgnoreCase(type) ? "order" : "service");
        List<Map<String, Object>> buckets = new ArrayList<>();
        Double nearest = null;
        int matchedTotal = 0;

        List<Double> dists = new ArrayList<>();
        for (VendorLocationEntity v : online) {
            if (category != null && !category.isBlank() && !v.getCategories().isEmpty()
                    && v.getCategories().stream().noneMatch(c -> c.equalsIgnoreCase(category))) {
                continue;
            }
            double d = ServiceMarketplaceService.haversineKm(rLat, rLng, v.getLat(), v.getLng());
            if (hyperlocalOnly && d > 20.0) {
                continue;
            }
            dists.add(d);
            if (nearest == null || d < nearest) nearest = d;
            matchedTotal++;
        }

        for (int i = 0; i < rings.size(); i++) {
            int r = rings.get(i);
            long count = dists.stream().filter(d -> d <= r).count();
            buckets.add(Map.of(
                    "ringIndex", i,
                    "radiusKm", r,
                    "label", r >= 1000 ? "All India" : ("Within " + r + " km"),
                    "vendorCount", count
            ));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("resolvedLat", rLat);
        out.put("resolvedLng", rLng);
        out.put("coordsSource", lat != null ? "gps" : "city_lookup");
        out.put("totalOnlineVendors", matchedTotal);
        out.put("nearestDistanceKm", nearest);
        if (hyperlocalOnly) {
            out.put("maxRadiusKm", 20);
        }
        out.put("rings", buckets);
        return out;
    }

    public Map<String, Object> createBroadcast(AuthUserPrincipal principal, Map<String, Object> body) {
        String refId = str(body.get("referenceId"));
        if (refId.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "referenceId is required.");

        String category = strOr(body.get("category"), "Multi-Category");
        String refNumber = strOr(body.get("referenceNumber"), refId);
        String broadcastType = switch (str(body.get("broadcastType")).toLowerCase()) {
            case "service" -> "service";
            case "delivery" -> "delivery";
            default -> "order";
        };
        List<Integer> rings = resolveRingsFor(category, refNumber, broadcastType);
        int firstRadius = rings.isEmpty() ? 3 : rings.get(0);
        int timeoutSecs = Math.max(10, Math.min(600, intVal(body.get("ringTimeoutSeconds"), properties.getGeo().getRingTimeoutSeconds())));

        String city = strOr(body.get("buyerCity"), "Bengaluru");
        String pin = str(body.get("buyerPostalCode"));
        double lat = num(body.get("buyerLat"), 0);
        double lng = num(body.get("buyerLng"), 0);
        boolean hasGps = Boolean.TRUE.equals(body.get("buyerHasGps")) || Math.abs(lat) > 0.001;
        if (!hasGps) {
            Map<String, Object> loc = locate(city, pin, "");
            lat = ((Number) loc.get("lat")).doubleValue();
            lng = ((Number) loc.get("lng")).doubleValue();
        }

        Instant now = Instant.now();
        GeoBroadcastEntity gb = new GeoBroadcastEntity();
        gb.setBroadcastId("geo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        gb.setBroadcastType(broadcastType);
        gb.setReferenceId(refId);
        gb.setReferenceNumber(strOr(body.get("referenceNumber"), refId));
        gb.setCategory(strOr(body.get("category"), "Multi-Category"));
        gb.setTitle(strOr(body.get("title"), "Customer Request"));
        gb.setItemSummary(str(body.get("itemSummary")));
        gb.setAmount(num(body.get("amount"), 0));
        gb.setPaymentMethod(strOr(body.get("paymentMethod"), "UPI"));
        gb.setPreferredVendorId(str(body.get("preferredVendorId")));
        gb.setBuyerId(principal.uid());
        gb.setBuyerName(strOr(body.get("buyerName"), principal.displayName()));
        gb.setBuyerPhone(str(body.get("buyerPhone")));
        gb.setBuyerAddress(str(body.get("buyerAddress")));
        gb.setBuyerCity(city);
        gb.setBuyerPostalCode(pin);
        gb.setBuyerLat(lat);
        gb.setBuyerLng(lng);
        gb.setBuyerHasGps(hasGps);
        gb.setRingsKmRaw(rings.stream().map(String::valueOf).toList());
        gb.setRingTimeoutSeconds(timeoutSecs);
        gb.setCurrentRingIndex(0);
        gb.setCurrentRadiusKm(firstRadius);
        gb.setNextEscalateAt(now.plusSeconds(timeoutSecs));
        gb.setAppTeamEscalateAt(now.plusSeconds(properties.getGeo().getAppTeamTimeoutSeconds()));
        gb.setStatus("searching");

        pingVendorsInRing(gb, 0, firstRadius, now);
        GeoBroadcastEntity saved = broadcastRepo.save(gb);
        sse.publish("geo", null);
        return toDto(saved);
    }

    public List<Map<String, Object>> listBroadcasts(AuthUserPrincipal principal, boolean isStaff, String scope, String typeFilter) {
        if ("vendor".equalsIgnoreCase(scope) || ("all".equalsIgnoreCase(scope) && isStaff)) {
            ensureDeliveryBroadcastsForPendingDispatches();
        }
        if ("vendor".equalsIgnoreCase(scope)) {
            backfillOpenBroadcastsForVendor(principal.uid(), "service_provider");
            backfillOpenBroadcastsForVendor(principal.uid(), "seller");
        }
        List<GeoBroadcastEntity> all = broadcastRepo.findAllByOrderByCreatedAtDesc();
        Instant now = Instant.now();
        for (GeoBroadcastEntity gb : all) {
            if ("searching".equals(gb.getStatus()) && gb.getNextEscalateAt() != null && now.isAfter(gb.getNextEscalateAt())) {
                escalateInternal(gb, false, now);
            }
        }

        return all.stream()
                .filter(gb -> typeFilter == null || typeFilter.isBlank() || typeFilter.equalsIgnoreCase(gb.getBroadcastType()))
                .filter(gb -> {
                    if ("all".equalsIgnoreCase(scope) && isStaff) return true;
                    if ("vendor".equalsIgnoreCase(scope)) {
                        return principal.uid().equals(gb.getAcceptedByVendorId())
                                || gb.getPings().stream().anyMatch(p -> principal.uid().equals(p.get("vendorId")));
                    }
                    return principal.uid().equals(gb.getBuyerId());
                })
                .map(gb -> {
                    Map<String, Object> dto = toDto(gb);
                    if ("vendor".equalsIgnoreCase(scope) && !principal.uid().equals(gb.getAcceptedByVendorId())) {
                        dto.put("buyerPhone", "");
                        String cityArea = (gb.getBuyerCity() == null || gb.getBuyerCity().isBlank()) ? "Nearby Area" : gb.getBuyerCity();
                        String pinSuffix = (gb.getBuyerPostalCode() != null && !gb.getBuyerPostalCode().isBlank()) ? " · PIN " + gb.getBuyerPostalCode() : "";
                        dto.put("buyerAddress", cityArea + pinSuffix);
                    }
                    return dto;
                })
                .toList();
    }

    public Map<String, Object> respondToBroadcast(AuthUserPrincipal principal, String broadcastId, String action, String declineReason) {
        GeoBroadcastEntity gb = broadcastRepo.findById(broadcastId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Broadcast not found."));
        Instant now = Instant.now();
        List<Map<String, Object>> pings = new ArrayList<>(gb.getPings());

        if ("decline".equalsIgnoreCase(action)) {
            for (Map<String, Object> ping : pings) {
                if (principal.uid().equals(ping.get("vendorId"))) {
                    ping.put("status", "declined");
                    ping.put("respondedAt", now.toString());
                    if (declineReason != null) ping.put("declineReason", declineReason);
                }
            }
            gb.setPings(pings);
            GeoBroadcastEntity saved = broadcastRepo.save(gb);
            sse.publish("geo", null);
            return toDto(saved);
        }

        if (!"searching".equals(gb.getStatus()) && !"escalated_to_app_team".equals(gb.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This broadcast has already been claimed or closed.");
        }
        if ("delivery".equalsIgnoreCase(gb.getBroadcastType())) {
            authHelper.requireDeliveryAuthorized();
        } else if ("service".equalsIgnoreCase(gb.getBroadcastType())) {
            authHelper.requireVerifiedServiceSupplier(principal.uid());
        } else {
            authHelper.requireVerifiedSeller(principal.uid());
        }
        gb.setStatus("accepted");
        gb.setAcceptedByVendorId(principal.uid());
        gb.setAcceptedByName(principal.displayName());
        gb.setAcceptedRingIndex(gb.getCurrentRingIndex());
        for (Map<String, Object> ping : pings) {
            if (principal.uid().equals(ping.get("vendorId"))) {
                ping.put("status", "accepted");
                ping.put("respondedAt", now.toString());
                if (ping.get("distanceKm") instanceof Number n) gb.setAcceptedDistanceKm(n.doubleValue());
            } else if ("pending".equals(ping.get("status"))) {
                ping.put("status", "expired");
            }
        }
        gb.setPings(pings);
        GeoBroadcastEntity saved = broadcastRepo.save(gb);
        sse.publish("geo", null);
        if ("delivery".equalsIgnoreCase(gb.getBroadcastType())) {
            sse.publish("delivery", null);
        }
        return toDto(saved);
    }

    public Map<String, Object> escalateNow(String broadcastId, boolean forceAppTeam) {
        GeoBroadcastEntity gb = broadcastRepo.findById(broadcastId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Broadcast not found."));
        escalateInternal(gb, forceAppTeam, Instant.now());
        sse.publish("geo", null);
        return toDto(gb);
    }

    public Map<String, Object> updateAppTeamStatus(AuthUserPrincipal principal, String broadcastId, String status, String note) {
        GeoBroadcastEntity gb = broadcastRepo.findById(broadcastId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Broadcast not found."));
        gb.setAppTeamStatus(status);
        gb.setAppTeamAssigneeEmail(principal.email());
        gb.setAppTeamAssigneeName(principal.displayName());
        if (note != null) gb.setAppTeamNote(note);
        GeoBroadcastEntity saved = broadcastRepo.save(gb);
        sse.publish("geo", null);
        return toDto(saved);
    }

    public Map<String, Object> cancelBroadcast(AuthUserPrincipal principal, String broadcastId) {
        GeoBroadcastEntity gb = broadcastRepo.findById(broadcastId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Broadcast not found."));
        if (!gb.getBuyerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the buyer can cancel this broadcast.");
        }
        gb.setStatus("cancelled");
        GeoBroadcastEntity saved = broadcastRepo.save(gb);
        sse.publish("geo", null);
        return toDto(saved);
    }

    private void escalateInternal(GeoBroadcastEntity gb, boolean forceAppTeam, Instant now) {
        List<Integer> rings = gb.getRingsKmRaw().stream().map(Integer::parseInt).toList();
        int nextIdx = gb.getCurrentRingIndex() + 1;
        if (forceAppTeam || nextIdx >= rings.size()) {
            gb.setStatus("escalated_to_app_team");
            gb.setEscalatedToAppTeamAt(now);
            gb.setAppTeamStatus("queued");
            gb.setNextEscalateAt(null);
            broadcastRepo.save(gb);
            return;
        }
        int nextRadius = rings.get(nextIdx);
        gb.setCurrentRingIndex(nextIdx);
        gb.setCurrentRadiusKm(nextRadius);
        gb.setNextEscalateAt(now.plusSeconds(gb.getRingTimeoutSeconds()));
        pingVendorsInRing(gb, nextIdx, nextRadius, now);
        broadcastRepo.save(gb);
    }

    public void activateSellerLocationAfterApproval(String userId) {
        String id = userId + ":seller";
        Optional<VendorLocationEntity> locOpt = locationRepo.findById(id);
        VendorLocationEntity loc;
        if (locOpt.isPresent()) {
            loc = locOpt.get();
            if (!loc.getIsOnline()) {
                loc.setIsOnline(true);
            }
        } else {
            Optional<SellerStoreEntity> storeOpt = sellerRepo.findById(userId);
            if (storeOpt.isEmpty()) return;
            SellerStoreEntity st = storeOpt.get();
            loc = new VendorLocationEntity();
            loc.setId(id);
            loc.setVendorId(userId);
            loc.setVendorType("seller");
            loc.setBusinessName(strOr(st.getStoreName(), "D-Zone Seller"));
            loc.setOwnerName(strOr(st.getStoreName(), "Seller"));
            loc.setCity(strOr(st.getCity(), "Bengaluru"));
            loc.setAreaName(strOr(st.getCity(), "Bengaluru"));
            loc.setPostalCode(str(st.getPostalCode()));
            Map<String, Object> resolved = locate(loc.getCity(), loc.getPostalCode(), loc.getAreaName());
            loc.setLat(((Number) resolved.get("lat")).doubleValue());
            loc.setLng(((Number) resolved.get("lng")).doubleValue());
            loc.setHasCoords(true);
            loc.setCoordsSource("city_lookup");
            if (st.getRegisteredCategories() != null && !st.getRegisteredCategories().isEmpty()) {
                loc.setCategories(new ArrayList<>(st.getRegisteredCategories()));
            }
            loc.setBaseRadiusKm(15);
            loc.setIsOnline(true);
        }
        locationRepo.save(loc);
        backfillOpenBroadcastsForVendor(userId, "seller");
    }

    public void ensureDeliveryBroadcastsForPendingDispatches() {
        for (DeliveryDispatchEntity d : dispatchRepo.findAllByOrderByCreatedAtDesc()) {
            if ("ready_for_pickup".equalsIgnoreCase(d.getStage())) {
                ensureDeliveryBroadcastForDispatch(d);
            }
        }
    }

    public void ensureDeliveryBroadcastForDispatch(DeliveryDispatchEntity dispatch) {
        if (dispatch == null || !"ready_for_pickup".equalsIgnoreCase(dispatch.getStage())) return;
        String dispatchId = dispatch.getDispatchId();
        if (dispatchId == null || dispatchId.isBlank()) return;

        boolean alreadyExists = broadcastRepo.findAllByOrderByCreatedAtDesc().stream()
                .anyMatch(gb -> "delivery".equalsIgnoreCase(gb.getBroadcastType())
                        && dispatchId.equals(gb.getReferenceId()));
        if (alreadyExists) return;

        String sellerPin = "";
        String pickupCity = str(dispatch.getPickupCity());
        String sellerAddress = "";
        if (dispatch.getSellerId() != null && !dispatch.getSellerId().isBlank()) {
            Optional<SellerStoreEntity> sellerOpt = sellerRepo.findById(dispatch.getSellerId());
            if (sellerOpt.isPresent()) {
                SellerStoreEntity st = sellerOpt.get();
                sellerPin = str(st.getPostalCode());
                if (pickupCity.isBlank()) pickupCity = str(st.getCity());
                sellerAddress = str(st.getAddressLine());
            }
        }
        if (pickupCity.isBlank()) pickupCity = strOr(dispatch.getShippingCity(), "Bengaluru");
        if (sellerPin.isBlank()) sellerPin = str(dispatch.getShippingPostalCode());

        double lat = dispatch.getPickupLat();
        double lng = dispatch.getPickupLng();
        boolean hasGps = Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001;
        if (!hasGps) {
            Map<String, Object> resolved = locate(pickupCity, sellerPin, "");
            lat = ((Number) resolved.get("lat")).doubleValue();
            lng = ((Number) resolved.get("lng")).doubleValue();
        }

        List<Integer> rings = resolveRingsFor("Delivery Boy & Local Courier", dispatch.getOrderNumber(), "delivery");
        int firstRadius = rings.isEmpty() ? 3 : rings.get(0);
        Instant now = Instant.now();

        GeoBroadcastEntity gb = new GeoBroadcastEntity();
        gb.setBroadcastId("geo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        gb.setBroadcastType("delivery");
        gb.setReferenceId(dispatchId);
        gb.setReferenceNumber(strOr(dispatch.getOrderNumber(), dispatchId));
        gb.setCategory("Delivery Boy & Local Courier");
        gb.setTitle(clamp("Pickup Ready · " + strOr(dispatch.getOrderNumber(), "Order"), 140));
        String summary = strOr(dispatch.getItemSummary(), dispatch.getProductTitle());
        String routeNote = strOr(dispatch.getStoreName(), "Seller") + " (" + pickupCity + (sellerPin.isBlank() ? "" : " " + sellerPin) + ") → " + strOr(dispatch.getShippingCity(), pickupCity);
        gb.setItemSummary(clamp(summary.isBlank() ? routeNote : summary + " · " + routeNote, 300));
        gb.setAmount(dispatch.getTotalAmount());
        gb.setPaymentMethod(strOr(dispatch.getPaymentMethod(), "COD"));
        gb.setPreferredVendorId("");
        gb.setBuyerId(strOr(dispatch.getSellerId(), strOr(dispatch.getBuyerId(), "platform_dispatch")));
        gb.setBuyerName(strOr(dispatch.getStoreName(), "Seller Pickup"));
        gb.setBuyerPhone("");
        gb.setBuyerAddress(clamp(sellerAddress.isBlank() ? pickupCity : sellerAddress, 200));
        gb.setBuyerCity(clamp(pickupCity, 80));
        gb.setBuyerPostalCode(clamp(sellerPin, 16));
        gb.setBuyerLat(lat);
        gb.setBuyerLng(lng);
        gb.setBuyerHasGps(hasGps);
        gb.setDeliveryDispatchId(dispatchId);
        gb.setRingsKmRaw(rings.stream().map(String::valueOf).toList());
        gb.setRingTimeoutSeconds(properties.getGeo().getRingTimeoutSeconds());
        gb.setCurrentRingIndex(0);
        gb.setCurrentRadiusKm(firstRadius);
        gb.setNextEscalateAt(now.plusSeconds(properties.getGeo().getRingTimeoutSeconds()));
        gb.setAppTeamEscalateAt(now.plusSeconds(properties.getGeo().getAppTeamTimeoutSeconds()));
        gb.setStatus("searching");

        pingVendorsInRing(gb, 0, firstRadius, now);
        broadcastRepo.save(gb);
        sse.publish("geo", null);
        sse.publish("delivery", null);
    }

    public void markDeliveryBroadcastClaimed(String dispatchId, String vendorId, String vendorName) {
        if (dispatchId == null || dispatchId.isBlank()) return;
        Instant now = Instant.now();
        boolean changed = false;
        for (GeoBroadcastEntity gb : broadcastRepo.findAllByOrderByCreatedAtDesc()) {
            if (!"delivery".equalsIgnoreCase(gb.getBroadcastType())) continue;
            if (!dispatchId.equals(gb.getReferenceId()) && !dispatchId.equals(gb.getDeliveryDispatchId())) continue;
            if ("accepted".equalsIgnoreCase(gb.getStatus()) || "cancelled".equalsIgnoreCase(gb.getStatus())) continue;
            gb.setStatus("accepted");
            gb.setAcceptedByVendorId(str(vendorId));
            gb.setAcceptedByName(clamp(strOr(vendorName, "Delivery Partner"), 80));
            List<Map<String, Object>> pings = new ArrayList<>(gb.getPings());
            for (Map<String, Object> ping : pings) {
                if (str(vendorId).equals(String.valueOf(ping.get("vendorId")))) {
                    ping.put("status", "accepted");
                    ping.put("respondedAt", now.toString());
                } else if ("pending".equals(ping.get("status"))) {
                    ping.put("status", "expired");
                }
            }
            gb.setPings(pings);
            broadcastRepo.save(gb);
            changed = true;
        }
        if (changed) {
            sse.publish("geo", null);
            sse.publish("delivery", null);
        }
    }

    public int backfillOpenBroadcastsForVendor(String vendorId, String vendorType) {
        if (vendorId == null || vendorId.isBlank()) return 0;
        String kycRole = "seller".equals(vendorType) ? "seller" : "service_supplier";
        if (!authHelper.isVerifiedVendor(vendorId, kycRole)) return 0;

        Optional<VendorLocationEntity> locOpt = locationRepo.findByVendorIdAndVendorType(vendorId, vendorType);
        if (locOpt.isEmpty() || !locOpt.get().getIsOnline()) return 0;
        VendorLocationEntity v = locOpt.get();

        Instant now = Instant.now();
        int addedCount = 0;
        boolean touchedDelivery = false;
        boolean touchedService = false;

        for (GeoBroadcastEntity gb : broadcastRepo.findAllByOrderByCreatedAtDesc()) {
            if (!"searching".equalsIgnoreCase(gb.getStatus())
                    && !"escalated_to_app_team".equalsIgnoreCase(gb.getStatus())) {
                continue;
            }
            String bType = gb.getBroadcastType() == null ? "order" : gb.getBroadcastType().toLowerCase();
            String requiredVendorType = "order".equals(bType) ? "seller" : "service_provider";
            if (!requiredVendorType.equals(vendorType)) continue;
            if (vendorId.equals(gb.getBuyerId())) continue;
            if (!vendorMatchesBroadcastCategory(v.getCategories(), gb.getCategory(), bType)) continue;

            boolean alreadyPinged = gb.getPings().stream()
                    .anyMatch(p -> vendorId.equals(String.valueOf(p.get("vendorId"))));
            if (alreadyPinged) continue;

            int effectiveRadiusKm = isHyperlocalCategoryOrRef(gb.getCategory(), gb.getReferenceNumber())
                    ? Math.min(Math.max(gb.getCurrentRadiusKm(), v.getBaseRadiusKm()), 20)
                    : Math.max(gb.getCurrentRadiusKm(), v.getBaseRadiusKm());

            MatchResult match = matchVendorToBroadcast(gb, v, effectiveRadiusKm);
            if (match == null) continue;

            List<Map<String, Object>> pings = new ArrayList<>(gb.getPings());
            Map<String, Object> ping = new LinkedHashMap<>();
            ping.put("vendorId", v.getVendorId());
            ping.put("vendorName", v.getBusinessName());
            ping.put("vendorCity", v.getCity());
            ping.put("vendorPostalCode", v.getPostalCode());
            ping.put("distanceKm", match.distanceKm());
            ping.put("matchReason", match.reason());
            ping.put("ringIndex", gb.getCurrentRingIndex());
            ping.put("radiusKm", effectiveRadiusKm);
            ping.put("notifiedAt", now.toString());
            ping.put("respondedAt", null);
            ping.put("status", "pending");
            pings.add(ping);
            gb.setPings(pings);
            broadcastRepo.save(gb);

            addedCount++;
            if ("delivery".equals(bType)) touchedDelivery = true;
            if ("service".equals(bType)) touchedService = true;
        }

        if (addedCount > 0) {
            sse.publish("geo", null);
            if (touchedDelivery) sse.publish("delivery", null);
            if (touchedService) sse.publish("services", vendorId);
        }
        return addedCount;
    }

    private record MatchResult(double distanceKm, String reason) {}

    private boolean vendorMatchesBroadcastCategory(List<String> vendorCats, String broadcastCategory, String broadcastType) {
        if (vendorCats == null || vendorCats.isEmpty()) return true;
        if ("delivery".equalsIgnoreCase(broadcastType)) {
            for (String c : vendorCats) {
                if (c == null) continue;
                String low = c.trim().toLowerCase();
                if (low.contains("delivery") || low.contains("courier") || low.contains("parcel")
                        || low.contains("logistics") || low.contains("rider") || low.contains("driver")
                        || low.contains("kooli") || low.contains("transport")) {
                    return true;
                }
            }
            return false;
        }
        if (broadcastCategory == null || broadcastCategory.isBlank() || "multi-category".equalsIgnoreCase(broadcastCategory.trim())) {
            return true;
        }
        String target = broadcastCategory.trim().toLowerCase();
        for (String c : vendorCats) {
            if (c != null && c.trim().equalsIgnoreCase(target)) return true;
        }
        return false;
    }

    private MatchResult matchVendorToBroadcast(GeoBroadcastEntity gb, VendorLocationEntity v, int effectiveRadiusKm) {
        boolean hyperlocal = isHyperlocalCategoryOrRef(gb.getCategory(), gb.getReferenceNumber());
        double dist = ServiceMarketplaceService.haversineKm(gb.getBuyerLat(), gb.getBuyerLng(), v.getLat(), v.getLng());
        boolean hasValidCoords = (Math.abs(gb.getBuyerLat()) > 0.001 || Math.abs(gb.getBuyerLng()) > 0.001)
                && (Math.abs(v.getLat()) > 0.001 || Math.abs(v.getLng()) > 0.001);

        String targetPin = digitsOnly(gb.getBuyerPostalCode());
        String vendorPin = digitsOnly(v.getPostalCode());
        if (targetPin.length() >= 6 && targetPin.equals(vendorPin)) {
            return new MatchResult(hasValidCoords ? dist : 0.0, "Same PIN Code");
        }
        String targetPrefix = targetPin.length() >= 3 ? targetPin.substring(0, 3) : "";
        String vendorPrefix = vendorPin.length() >= 3 ? vendorPin.substring(0, 3) : "";
        if (!targetPrefix.isEmpty() && targetPrefix.equals(vendorPrefix)) {
            return new MatchResult(hasValidCoords ? dist : -1.0, "Same PIN Zone");
        }
        if (hasValidCoords && dist <= effectiveRadiusKm) {
            return new MatchResult(dist, "GPS Nearby");
        }
        String targetCity = normalizeCityName(gb.getBuyerCity());
        String vendorCity = normalizeCityName(v.getCity());
        if (!targetCity.isEmpty() && !vendorCity.isEmpty()
                && (targetCity.equals(vendorCity) || targetCity.contains(vendorCity) || vendorCity.contains(targetCity))) {
            if (!hyperlocal || !hasValidCoords || dist <= 20.0) {
                return new MatchResult(hasValidCoords ? dist : -1.0, "Same City");
            }
        }
        return null;
    }

    private String digitsOnly(String raw) {
        return raw == null ? "" : raw.replaceAll("\\D", "");
    }

    private String clamp(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }

    private void pingVendorsInRing(GeoBroadcastEntity gb, int ringIdx, int radiusKm, Instant now) {
        int effectiveRadiusKm = isHyperlocalCategoryOrRef(gb.getCategory(), gb.getReferenceNumber())
                ? Math.min(radiusKm, 20)
                : radiusKm;
        String bType = gb.getBroadcastType() == null ? "order" : gb.getBroadcastType().toLowerCase();
        String vendorType = "order".equals(bType) ? "seller" : "service_provider";
        String kycRole = "seller".equals(vendorType) ? "seller" : "service_supplier";
        List<VendorLocationEntity> candidates = new ArrayList<>(locationRepo.findByVendorTypeAndIsOnlineTrue(vendorType));
        candidates.sort(Comparator.comparingDouble(v ->
                ServiceMarketplaceService.haversineKm(gb.getBuyerLat(), gb.getBuyerLng(), v.getLat(), v.getLng())));
        List<Map<String, Object>> pings = new ArrayList<>(gb.getPings());
        Set<String> alreadyPinged = new HashSet<>();
        for (Map<String, Object> p : pings) alreadyPinged.add(String.valueOf(p.get("vendorId")));

        int newPings = 0;
        for (VendorLocationEntity v : candidates) {
            if (alreadyPinged.contains(v.getVendorId()) || v.getVendorId().equals(gb.getBuyerId())) continue;
            if (!authHelper.isVerifiedVendor(v.getVendorId(), kycRole)) continue;
            if (!vendorMatchesBroadcastCategory(v.getCategories(), gb.getCategory(), bType)) continue;
            MatchResult match = matchVendorToBroadcast(gb, v, effectiveRadiusKm);
            if (match != null) {
                Map<String, Object> ping = new LinkedHashMap<>();
                ping.put("vendorId", v.getVendorId());
                ping.put("vendorName", v.getBusinessName());
                ping.put("vendorCity", v.getCity());
                ping.put("vendorPostalCode", v.getPostalCode());
                ping.put("distanceKm", match.distanceKm());
                ping.put("matchReason", match.reason());
                ping.put("ringIndex", ringIdx);
                ping.put("radiusKm", effectiveRadiusKm);
                ping.put("notifiedAt", now.toString());
                ping.put("respondedAt", null);
                ping.put("status", "pending");
                pings.add(ping);
                alreadyPinged.add(v.getVendorId());
                newPings++;
            }
        }
        gb.setPings(pings);

        List<Map<String, Object>> logs = new ArrayList<>(gb.getEscalationLog());
        logs.add(Map.of(
                "ringIndex", ringIdx,
                "radiusKm", effectiveRadiusKm,
                "radiusLabel", effectiveRadiusKm >= 1000 ? "All India" : (effectiveRadiusKm + " km"),
                "notifiedCount", newPings,
                "reason", ringIdx == 0 ? "Initial nearby radar broadcast" : "Expanded search ring",
                "at", now.toString()
        ));
        gb.setEscalationLog(logs);
    }

    public Map<String, Object> toDto(GeoBroadcastEntity gb) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("broadcastId", gb.getBroadcastId());
        dto.put("broadcastType", gb.getBroadcastType());
        dto.put("referenceId", gb.getReferenceId());
        dto.put("referenceNumber", gb.getReferenceNumber());
        dto.put("category", gb.getCategory());
        dto.put("title", gb.getTitle());
        dto.put("itemSummary", gb.getItemSummary());
        dto.put("amount", gb.getAmount());
        dto.put("paymentMethod", gb.getPaymentMethod());
        dto.put("preferredVendorId", gb.getPreferredVendorId());
        dto.put("buyerId", gb.getBuyerId());
        dto.put("buyerName", gb.getBuyerName());
        dto.put("buyerPhone", gb.getBuyerPhone());
        dto.put("buyerAddress", gb.getBuyerAddress());
        dto.put("buyerCity", gb.getBuyerCity());
        dto.put("buyerPostalCode", gb.getBuyerPostalCode());
        dto.put("buyerLat", gb.getBuyerLat());
        dto.put("buyerLng", gb.getBuyerLng());
        dto.put("buyerHasGps", gb.isBuyerHasGps());
        dto.put("ringsKm", gb.getRingsKmRaw().stream().map(Integer::parseInt).toList());
        dto.put("ringTimeoutSeconds", gb.getRingTimeoutSeconds());
        dto.put("currentRingIndex", gb.getCurrentRingIndex());
        dto.put("currentRadiusKm", gb.getCurrentRadiusKm());
        dto.put("nextEscalateAt", gb.getNextEscalateAt() != null ? gb.getNextEscalateAt().toString() : null);
        dto.put("appTeamEscalateAt", gb.getAppTeamEscalateAt() != null ? gb.getAppTeamEscalateAt().toString() : null);
        dto.put("escalatedToAppTeamAt", gb.getEscalatedToAppTeamAt() != null ? gb.getEscalatedToAppTeamAt().toString() : null);
        dto.put("appTeamStatus", gb.getAppTeamStatus());
        dto.put("appTeamAssigneeEmail", gb.getAppTeamAssigneeEmail());
        dto.put("appTeamAssigneeName", gb.getAppTeamAssigneeName());
        dto.put("appTeamNote", gb.getAppTeamNote());
        dto.put("supportTicketId", gb.getSupportTicketId());
        dto.put("supportTicketNumber", gb.getSupportTicketNumber());
        dto.put("deliveryDispatchId", gb.getDeliveryDispatchId());
        dto.put("status", gb.getStatus());
        dto.put("acceptedByVendorId", gb.getAcceptedByVendorId());
        dto.put("acceptedByName", gb.getAcceptedByName());
        dto.put("acceptedDistanceKm", gb.getAcceptedDistanceKm());
        dto.put("acceptedRingIndex", gb.getAcceptedRingIndex());
        dto.put("pings", gb.getPings());
        dto.put("escalationLog", gb.getEscalationLog());
        dto.put("createdAt", gb.getCreatedAt().toString());
        dto.put("updatedAt", gb.getUpdatedAt().toString());
        return dto;
    }

    public Map<String, Object> getDrivingRoute(double fromLat, double fromLng, double toLat, double toLng) {
        boolean validFrom = Math.abs(fromLat) > 0.001 || Math.abs(fromLng) > 0.001;
        boolean validTo = Math.abs(toLat) > 0.001 || Math.abs(toLng) > 0.001;
        if (!validFrom || !validTo) {
            return Map.of("waypoints", List.of(), "distanceKm", 0.0, "etaMinutes", 0, "source", "none");
        }

        String rCacheKey = String.format(java.util.Locale.ROOT, "%.4f,%.4f|%.4f,%.4f", fromLat, fromLng, toLat, toLng);
        Map<String, Object> cachedRoute = routeCache.get(rCacheKey);
        if (cachedRoute != null) {
            return cachedRoute;
        }

        // 1. Geoapify Directions / Routing API
        String geoapifyKey = properties.getGeo().getGeoapifyApiKey();
        if (geoapifyKey != null && !geoapifyKey.isBlank()) {
            try {
                String urlStr = "https://api.geoapify.com/v1/routing?waypoints="
                        + fromLat + "," + fromLng + "%7C" + toLat + "," + toLng
                        + "&mode=drive&apiKey="
                        + java.net.URLEncoder.encode(geoapifyKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
                var client = java.net.http.HttpClient.newHttpClient();
                var req = java.net.http.HttpRequest.newBuilder()
                        .uri(java.net.URI.create(urlStr))
                        .header("Accept", "application/json")
                        .timeout(java.time.Duration.ofMillis(2400))
                        .GET()
                        .build();
                var resp = client.send(req, java.net.http.HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() == 200) {
                    var json = new com.fasterxml.jackson.databind.ObjectMapper().readTree(resp.body());
                    var feat = json.path("features").path(0);
                    if (!feat.isMissingNode()) {
                        var props = feat.path("properties");
                        double distKm = Math.round((props.path("distance").asDouble(0) / 1000.0) * 100.0) / 100.0;
                        int etaMins = Math.max(3, (int) Math.ceil(props.path("time").asDouble(0) / 60.0));
                        var geom = feat.path("geometry");
                        List<Map<String, Double>> pts = new ArrayList<>();
                        var coords = "MultiLineString".equals(geom.path("type").asText())
                                ? geom.path("coordinates").path(0)
                                : geom.path("coordinates");
                        if (coords.isArray() && coords.size() > 1) {
                            int step = Math.max(1, coords.size() / 28);
                            for (int i = 0; i < coords.size(); i += step) {
                                var c = coords.get(i);
                                if (c.isArray() && c.size() >= 2) {
                                    pts.add(Map.of("lat", c.get(1).asDouble(), "lng", c.get(0).asDouble()));
                                }
                            }
                            var last = coords.get(coords.size() - 1);
                            if (last.isArray() && last.size() >= 2) {
                                pts.add(Map.of("lat", last.get(1).asDouble(), "lng", last.get(0).asDouble()));
                            }
                        }
                        if (pts.size() >= 2) {
                            Map<String, Object> out = new LinkedHashMap<>();
                            out.put("waypoints", pts);
                            out.put("distanceKm", distKm);
                            out.put("etaMinutes", etaMins);
                            out.put("source", "geoapify_routing");
                            routeCache.put(rCacheKey, out);
                            return out;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        // 2. Google Maps Platform Directions API fallback (when configured)
        String googleMapsKey = properties.getGeo().getGoogleMapsApiKey();
        if (googleMapsKey != null && !googleMapsKey.isBlank()) {
            try {
                String gUrl = "https://maps.googleapis.com/maps/api/directions/json?origin="
                        + fromLat + "," + fromLng
                        + "&destination=" + toLat + "," + toLng
                        + "&mode=driving&region=in&key="
                        + java.net.URLEncoder.encode(googleMapsKey.trim(), java.nio.charset.StandardCharsets.UTF_8);
                var client = java.net.http.HttpClient.newHttpClient();
                var req = java.net.http.HttpRequest.newBuilder()
                        .uri(java.net.URI.create(gUrl))
                        .timeout(java.time.Duration.ofMillis(2600))
                        .GET()
                        .build();
                var resp = client.send(req, java.net.http.HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() == 200) {
                    var json = new com.fasterxml.jackson.databind.ObjectMapper().readTree(resp.body());
                    if ("OK".equals(json.path("status").asText()) && json.path("routes").size() > 0) {
                        var firstRoute = json.path("routes").get(0);
                        var firstLeg = firstRoute.path("legs").path(0);
                        double distKm = Math.round((firstLeg.path("distance").path("value").asDouble(0) / 1000.0) * 100.0) / 100.0;
                        int etaMins = Math.max(2, (int) Math.ceil(firstLeg.path("duration").path("value").asDouble(0) / 60.0));
                        String encodedPoly = firstRoute.path("overview_polyline").path("points").asText("");
                        List<Map<String, Double>> gPts = decodeGooglePolyline(encodedPoly);
                        if (gPts.size() >= 2) {
                            Map<String, Object> out = new LinkedHashMap<>();
                            out.put("waypoints", gPts);
                            out.put("distanceKm", distKm);
                            out.put("etaMinutes", etaMins);
                            out.put("source", "google_maps_directions");
                            routeCache.put(rCacheKey, out);
                            return out;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        // Smooth curved fallback route between store & customer when routing API is unreachable
        double straightKm = ServiceMarketplaceService.haversineKm(fromLat, fromLng, toLat, toLng);
        double distKm = Math.round(Math.max(0.4, straightKm * 1.24) * 100.0) / 100.0;
        int etaMins = Math.max(6, Math.min(90, (int) Math.ceil(distKm * 3.2) + 5));
        List<Map<String, Double>> fallbackPts = new ArrayList<>();
        int segments = 10;
        double dLat = toLat - fromLat;
        double dLng = toLng - fromLng;
        for (int i = 0; i <= segments; i++) {
            double t = (double) i / segments;
            double curve = Math.sin(t * Math.PI) * 0.0045;
            double lat = fromLat + dLat * t + curve * (dLng >= 0 ? 1 : -1);
            double lng = fromLng + dLng * t - curve * 0.6;
            fallbackPts.add(Map.of("lat", Math.round(lat * 1_000_000.0) / 1_000_000.0, "lng", Math.round(lng * 1_000_000.0) / 1_000_000.0));
        }
        Map<String, Object> fallbackOut = Map.of(
                "waypoints", fallbackPts,
                "distanceKm", distKm,
                "etaMinutes", etaMins,
                "source", "interpolated_route"
        );
        routeCache.put(rCacheKey, fallbackOut);
        return fallbackOut;
    }

    private List<Map<String, Double>> decodeGooglePolyline(String encoded) {
        List<Map<String, Double>> poly = new ArrayList<>();
        if (encoded == null || encoded.isBlank()) return poly;
        int index = 0, len = encoded.length();
        int lat = 0, lng = 0;
        while (index < len) {
            int b, shift = 0, result = 0;
            do {
                b = encoded.charAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20 && index < len);
            int dlat = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
            lat += dlat;

            shift = 0;
            result = 0;
            do {
                b = encoded.charAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20 && index < len);
            int dlng = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
            lng += dlng;

            poly.add(Map.of("lat", lat / 1E5, "lng", lng / 1E5));
        }
        return poly;
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private double num(Object o, double fb) {
        if (o instanceof Number n) return n.doubleValue();
        try { return o == null ? fb : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
    private int intVal(Object o, int fb) {
        if (o instanceof Number n) return n.intValue();
        try { return o == null ? fb : Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
