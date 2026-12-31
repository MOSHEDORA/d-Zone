package com.dzone.app.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.Arrays;
import java.util.List;

@ConfigurationProperties(prefix = "dzone")
public class AppProperties {

    private Jwt jwt = new Jwt();
    private Auth auth = new Auth();
    private Access access = new Access();
    private Commerce commerce = new Commerce();
    private Geo geo = new Geo();
    private Payments payments = new Payments();
    private Catalog catalog = new Catalog();
    private Cors cors = new Cors();
    private Google google = new Google();
    private PythonMl pythonMl = new PythonMl();
    private Logistics logistics = new Logistics();
    private KeepAlive keepalive = new KeepAlive();
    private Kafka kafka = new Kafka();
    private Solr solr = new Solr();
    private Affiliate affiliate = new Affiliate();

    public Auth getAuth() { return auth; }
    public void setAuth(Auth auth) { this.auth = auth; }

    public Jwt getJwt() { return jwt; }
    public void setJwt(Jwt jwt) { this.jwt = jwt; }
    public Access getAccess() { return access; }
    public void setAccess(Access access) { this.access = access; }
    public Commerce getCommerce() { return commerce; }
    public void setCommerce(Commerce commerce) { this.commerce = commerce; }
    public Geo getGeo() { return geo; }
    public void setGeo(Geo geo) { this.geo = geo; }
    public Payments getPayments() { return payments; }
    public void setPayments(Payments payments) { this.payments = payments; }
    public Catalog getCatalog() { return catalog; }
    public void setCatalog(Catalog catalog) { this.catalog = catalog; }
    public Cors getCors() { return cors; }
    public void setCors(Cors cors) { this.cors = cors; }
    public Google getGoogle() { return google; }
    public void setGoogle(Google google) { this.google = google; }
    public PythonMl getPythonMl() { return pythonMl; }
    public void setPythonMl(PythonMl pythonMl) { this.pythonMl = pythonMl; }
    public Logistics getLogistics() { return logistics; }
    public void setLogistics(Logistics logistics) { this.logistics = logistics; }
    public KeepAlive getKeepalive() { return keepalive; }
    public void setKeepalive(KeepAlive keepalive) { this.keepalive = keepalive; }
    public Kafka getKafka() { return kafka; }
    public void setKafka(Kafka kafka) { this.kafka = kafka; }
    public Solr getSolr() { return solr; }
    public void setSolr(Solr solr) { this.solr = solr; }
    public Affiliate getAffiliate() { return affiliate; }
    public void setAffiliate(Affiliate affiliate) { this.affiliate = affiliate; }

    public static class Kafka {
        private boolean enabled = false;
        private String bootstrapServers = "localhost:9092";
        private String groupId = "dzone-backend";
        private String topicPrefix = "dzone.events";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getBootstrapServers() { return bootstrapServers; }
        public void setBootstrapServers(String bootstrapServers) { this.bootstrapServers = bootstrapServers; }
        public String getGroupId() { return groupId; }
        public void setGroupId(String groupId) { this.groupId = groupId; }
        public String getTopicPrefix() { return topicPrefix; }
        public void setTopicPrefix(String topicPrefix) { this.topicPrefix = topicPrefix; }

        public String resolveKafkaTopic(String domainTopic) {
            String t = domainTopic == null ? "" : domainTopic.trim().toLowerCase();
            return switch (t) {
                case "products", "seller" -> topicPrefix + ".products";
                case "orders", "cart", "wishlist", "shopping_list", "payouts" -> topicPrefix + ".orders";
                case "delivery", "returns" -> topicPrefix + ".delivery";
                case "services", "geo" -> topicPrefix + ".services";
                case "profile", "support" -> topicPrefix + ".notifications";
                default -> topicPrefix + ".general";
            };
        }
    }

    public static class Solr {
        private boolean enabled = false;
        private String url = "http://localhost:8983/solr";
        private String core = "dzone_products";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getUrl() { return url; }
        public void setUrl(String url) { this.url = url; }
        public String getCore() { return core; }
        public void setCore(String core) { this.core = core; }
    }

    public static class KeepAlive {
        private boolean enabled = true;
        private long intervalMs = 780000L;
        private long initialDelayMs = 120000L;
        private String targetUrl = "";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public long getIntervalMs() { return intervalMs; }
        public void setIntervalMs(long intervalMs) { this.intervalMs = intervalMs; }
        public long getInitialDelayMs() { return initialDelayMs; }
        public void setInitialDelayMs(long initialDelayMs) { this.initialDelayMs = initialDelayMs; }
        public String getTargetUrl() { return targetUrl; }
        public void setTargetUrl(String targetUrl) { this.targetUrl = targetUrl; }
    }

    public static class Logistics {
        private double localMaxDistanceKm = 35.0;
        private String webhookSecret = "";
        private String delhiveryToken = "";
        private String bluedartApiKey = "";
        private String shiprocketToken = "";

        public double getLocalMaxDistanceKm() { return localMaxDistanceKm; }
        public void setLocalMaxDistanceKm(double localMaxDistanceKm) { this.localMaxDistanceKm = localMaxDistanceKm; }
        public String getWebhookSecret() { return webhookSecret; }
        public void setWebhookSecret(String webhookSecret) { this.webhookSecret = webhookSecret; }
        public String getDelhiveryToken() { return delhiveryToken; }
        public void setDelhiveryToken(String delhiveryToken) { this.delhiveryToken = delhiveryToken; }
        public String getBluedartApiKey() { return bluedartApiKey; }
        public void setBluedartApiKey(String bluedartApiKey) { this.bluedartApiKey = bluedartApiKey; }
        public String getShiprocketToken() { return shiprocketToken; }
        public void setShiprocketToken(String shiprocketToken) { this.shiprocketToken = shiprocketToken; }
    }

    public static class PythonMl {
        private boolean enabled = true;
        private String executable = "";
        private String scriptPath = "../python_ml/dzone_ml_engine.py";
        private int timeoutSeconds = 15;

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getExecutable() { return executable; }
        public void setExecutable(String executable) { this.executable = executable; }
        public String getScriptPath() { return scriptPath; }
        public void setScriptPath(String scriptPath) { this.scriptPath = scriptPath; }
        public int getTimeoutSeconds() { return timeoutSeconds; }
        public void setTimeoutSeconds(int timeoutSeconds) { this.timeoutSeconds = timeoutSeconds; }
    }

    public static class Google {
        private String clientId = "";

        public String getClientId() { return clientId; }
        public void setClientId(String clientId) { this.clientId = clientId; }
    }

    public static class Jwt {
        private String secret;
        private long expirationMs = 604800000L;

        public String getSecret() { return secret; }
        public void setSecret(String secret) { this.secret = secret; }
        public long getExpirationMs() { return expirationMs; }
        public void setExpirationMs(long expirationMs) { this.expirationMs = expirationMs; }
    }

    public static class Access {
        private String primaryAdminEmail = "jpavisualsmedia@gmail.com";
        private String additionalAdminEmails = "";

        public String getPrimaryAdminEmail() { return primaryAdminEmail; }
        public void setPrimaryAdminEmail(String primaryAdminEmail) { this.primaryAdminEmail = primaryAdminEmail; }
        public String getAdditionalAdminEmails() { return additionalAdminEmails; }
        public void setAdditionalAdminEmails(String additionalAdminEmails) { this.additionalAdminEmails = additionalAdminEmails; }
    }

    public static class Commerce {
        private double platformFeeRate = 0.08;

        public double getPlatformFeeRate() { return platformFeeRate; }
        public void setPlatformFeeRate(double platformFeeRate) { this.platformFeeRate = platformFeeRate; }
    }

    public static class Auth {
        private boolean allowQuickSignin = false;
        private boolean allowDevResetCode = false;

        public boolean isAllowQuickSignin() { return allowQuickSignin; }
        public void setAllowQuickSignin(boolean allowQuickSignin) { this.allowQuickSignin = allowQuickSignin; }
        public boolean isAllowDevResetCode() { return allowDevResetCode; }
        public void setAllowDevResetCode(boolean allowDevResetCode) { this.allowDevResetCode = allowDevResetCode; }
    }

    public static class Geo {
        private String ringsKm = "5,15,40,100,5000";
        private int ringTimeoutSeconds = 45;
        private int appTeamTimeoutSeconds = 120;
        private String googleMapsApiKey = "";
        private String geoapifyApiKey = "";

        public String getRingsKm() { return ringsKm; }
        public void setRingsKm(String ringsKm) { this.ringsKm = ringsKm; }
        public int getRingTimeoutSeconds() { return ringTimeoutSeconds; }
        public void setRingTimeoutSeconds(int ringTimeoutSeconds) { this.ringTimeoutSeconds = ringTimeoutSeconds; }
        public int getAppTeamTimeoutSeconds() { return appTeamTimeoutSeconds; }
        public void setAppTeamTimeoutSeconds(int appTeamTimeoutSeconds) { this.appTeamTimeoutSeconds = appTeamTimeoutSeconds; }
        public String getGoogleMapsApiKey() { return googleMapsApiKey; }
        public void setGoogleMapsApiKey(String googleMapsApiKey) { this.googleMapsApiKey = googleMapsApiKey; }
        public String getGeoapifyApiKey() { return geoapifyApiKey; }
        public void setGeoapifyApiKey(String geoapifyApiKey) { this.geoapifyApiKey = geoapifyApiKey; }

        public List<Integer> getRingsList() {
            return Arrays.stream(ringsKm.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(s -> {
                        try { return Integer.parseInt(s); } catch (NumberFormatException e) { return -1; }
                    })
                    .filter(n -> n > 0)
                    .toList();
        }
    }

    public static class Payments {
        private String razorpayKeyId = "";
        private String razorpayKeySecret = "";
        private String razorpayWebhookSecret = "";

        public String getRazorpayKeyId() { return razorpayKeyId; }
        public void setRazorpayKeyId(String razorpayKeyId) { this.razorpayKeyId = razorpayKeyId; }
        public String getRazorpayKeySecret() { return razorpayKeySecret; }
        public void setRazorpayKeySecret(String razorpayKeySecret) { this.razorpayKeySecret = razorpayKeySecret; }
        public String getRazorpayWebhookSecret() { return razorpayWebhookSecret; }
        public void setRazorpayWebhookSecret(String razorpayWebhookSecret) { this.razorpayWebhookSecret = razorpayWebhookSecret; }
    }

    public static class Catalog {
        private String datasetsDir = "../data/github_datasets_cache";

        public String getDatasetsDir() { return datasetsDir; }
        public void setDatasetsDir(String datasetsDir) { this.datasetsDir = datasetsDir; }
    }

    public static class Cors {
        private String allowedOrigins = "http://localhost:5173";

        public String getAllowedOrigins() { return allowedOrigins; }
        public void setAllowedOrigins(String allowedOrigins) { this.allowedOrigins = allowedOrigins; }
    }

    public static class Affiliate {
        private boolean enabled = true;
        private String amazonTag = "doraapps777-21";
        private String amazonCredentialId = "";
        private String amazonCredentialSecret = "";
        private String amazonCredentialVersion = "3.2";
        private String amazonMarketplace = "www.amazon.in";
        private String amazonCreatorsBaseUrl = "https://creatorsapi.amazon";
        private String amazonAuthEndpoint = "";
        private String amazonAccessKey = "";
        private String amazonSecretKey = "";
        private String amazonRegion = "eu-west-1";
        private String amazonHost = "webservices.amazon.in";
        private String flipkartId = "dzone";
        private String flipkartToken = "";
        private String cuelinksToken = "";
        private String cuelinksChannelId = "";
        private String earnkaroId = "";
        private String meeshoPartnerId = "";
        private String myntraPartnerId = "";
        private String cromaPartnerId = "";
        private String ajioPartnerId = "";
        private String bigbasketPartnerId = "";
        private String nykaaPartnerId = "";
        private String tatacliqPartnerId = "";
        private String jiomartPartnerId = "";
        private boolean refreshEnabled = false;
        private String refreshCron = "0 0 */6 * * *";
        private boolean discoveryEnabled = true;
        private String discoveryCron = "0 */15 * * * *";
        private int maxAffiliateProducts = 120;
        private int snapshotRetentionDays = 180;

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getAmazonTag() { return amazonTag; }
        public void setAmazonTag(String amazonTag) { this.amazonTag = amazonTag; }
        public String getAmazonCredentialId() { return amazonCredentialId; }
        public void setAmazonCredentialId(String amazonCredentialId) { this.amazonCredentialId = amazonCredentialId; }
        public String getAmazonCredentialSecret() { return amazonCredentialSecret; }
        public void setAmazonCredentialSecret(String amazonCredentialSecret) { this.amazonCredentialSecret = amazonCredentialSecret; }
        public String getAmazonCredentialVersion() { return amazonCredentialVersion; }
        public void setAmazonCredentialVersion(String amazonCredentialVersion) { this.amazonCredentialVersion = amazonCredentialVersion; }
        public String getAmazonMarketplace() { return amazonMarketplace; }
        public void setAmazonMarketplace(String amazonMarketplace) { this.amazonMarketplace = amazonMarketplace; }
        public String getAmazonCreatorsBaseUrl() { return amazonCreatorsBaseUrl; }
        public void setAmazonCreatorsBaseUrl(String amazonCreatorsBaseUrl) { this.amazonCreatorsBaseUrl = amazonCreatorsBaseUrl; }
        public String getAmazonAuthEndpoint() { return amazonAuthEndpoint; }
        public void setAmazonAuthEndpoint(String amazonAuthEndpoint) { this.amazonAuthEndpoint = amazonAuthEndpoint; }
        public String getAmazonAccessKey() { return amazonAccessKey; }
        public void setAmazonAccessKey(String amazonAccessKey) { this.amazonAccessKey = amazonAccessKey; }
        public String getAmazonSecretKey() { return amazonSecretKey; }
        public void setAmazonSecretKey(String amazonSecretKey) { this.amazonSecretKey = amazonSecretKey; }
        public String getAmazonRegion() { return amazonRegion; }
        public void setAmazonRegion(String amazonRegion) { this.amazonRegion = amazonRegion; }
        public String getAmazonHost() { return amazonHost; }
        public void setAmazonHost(String amazonHost) { this.amazonHost = amazonHost; }
        public String getFlipkartId() { return flipkartId; }
        public void setFlipkartId(String flipkartId) { this.flipkartId = flipkartId; }
        public String getFlipkartToken() { return flipkartToken; }
        public void setFlipkartToken(String flipkartToken) { this.flipkartToken = flipkartToken; }
        public String getCuelinksToken() { return cuelinksToken; }
        public void setCuelinksToken(String cuelinksToken) { this.cuelinksToken = cuelinksToken; }
        public String getCuelinksChannelId() { return cuelinksChannelId; }
        public void setCuelinksChannelId(String cuelinksChannelId) { this.cuelinksChannelId = cuelinksChannelId; }
        public String getEarnkaroId() { return earnkaroId; }
        public void setEarnkaroId(String earnkaroId) { this.earnkaroId = earnkaroId; }
        public String getMeeshoPartnerId() { return meeshoPartnerId; }
        public void setMeeshoPartnerId(String meeshoPartnerId) { this.meeshoPartnerId = meeshoPartnerId; }
        public String getMyntraPartnerId() { return myntraPartnerId; }
        public void setMyntraPartnerId(String myntraPartnerId) { this.myntraPartnerId = myntraPartnerId; }
        public String getCromaPartnerId() { return cromaPartnerId; }
        public void setCromaPartnerId(String cromaPartnerId) { this.cromaPartnerId = cromaPartnerId; }
        public String getAjioPartnerId() { return ajioPartnerId; }
        public void setAjioPartnerId(String ajioPartnerId) { this.ajioPartnerId = ajioPartnerId; }
        public String getBigbasketPartnerId() { return bigbasketPartnerId; }
        public void setBigbasketPartnerId(String bigbasketPartnerId) { this.bigbasketPartnerId = bigbasketPartnerId; }
        public String getNykaaPartnerId() { return nykaaPartnerId; }
        public void setNykaaPartnerId(String nykaaPartnerId) { this.nykaaPartnerId = nykaaPartnerId; }
        public String getTatacliqPartnerId() { return tatacliqPartnerId; }
        public void setTatacliqPartnerId(String tatacliqPartnerId) { this.tatacliqPartnerId = tatacliqPartnerId; }
        public String getJiomartPartnerId() { return jiomartPartnerId; }
        public void setJiomartPartnerId(String jiomartPartnerId) { this.jiomartPartnerId = jiomartPartnerId; }
        public boolean isRefreshEnabled() { return refreshEnabled; }
        public void setRefreshEnabled(boolean refreshEnabled) { this.refreshEnabled = refreshEnabled; }
        public String getRefreshCron() { return refreshCron; }
        public void setRefreshCron(String refreshCron) { this.refreshCron = refreshCron; }
        public boolean isDiscoveryEnabled() { return discoveryEnabled; }
        public void setDiscoveryEnabled(boolean discoveryEnabled) { this.discoveryEnabled = discoveryEnabled; }
        public String getDiscoveryCron() { return discoveryCron; }
        public void setDiscoveryCron(String discoveryCron) { this.discoveryCron = discoveryCron; }
        public int getMaxAffiliateProducts() { return maxAffiliateProducts; }
        public void setMaxAffiliateProducts(int maxAffiliateProducts) { this.maxAffiliateProducts = maxAffiliateProducts; }
        public int getSnapshotRetentionDays() { return snapshotRetentionDays; }
        public void setSnapshotRetentionDays(int snapshotRetentionDays) { this.snapshotRetentionDays = snapshotRetentionDays; }
    }
}
