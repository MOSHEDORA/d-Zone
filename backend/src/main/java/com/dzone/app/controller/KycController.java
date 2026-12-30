package com.dzone.app.controller;

import com.dzone.app.model.SellerPayoutAccountEntity;
import com.dzone.app.model.ServiceProviderEntity;
import com.dzone.app.model.VendorKycDocumentEntity;
import com.dzone.app.model.VendorKycEntity;
import com.dzone.app.repository.SellerPayoutAccountRepository;
import com.dzone.app.repository.ServiceProviderRepository;
import com.dzone.app.repository.VendorKycDocumentRepository;
import com.dzone.app.repository.VendorKycRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.GeoDispatchService;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.ServiceMarketplaceService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/kyc")
public class KycController {

    private final AuthHelper authHelper;
    private final VendorKycRepository kycRepo;
    private final VendorKycDocumentRepository docRepo;
    private final ServiceProviderRepository spRepo;
    private final SellerPayoutAccountRepository payoutRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final ServiceMarketplaceService serviceMarketplaceService;
    private final GeoDispatchService geoDispatchService;
    private final RealtimeEventService sse;

    public KycController(
            AuthHelper authHelper,
            VendorKycRepository kycRepo,
            VendorKycDocumentRepository docRepo,
            ServiceProviderRepository spRepo,
            SellerPayoutAccountRepository payoutRepo,
            VendorLocationRepository vendorLocationRepo,
            ServiceMarketplaceService serviceMarketplaceService,
            GeoDispatchService geoDispatchService,
            RealtimeEventService sse
    ) {
        this.authHelper = authHelper;
        this.kycRepo = kycRepo;
        this.docRepo = docRepo;
        this.spRepo = spRepo;
        this.payoutRepo = payoutRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.serviceMarketplaceService = serviceMarketplaceService;
        this.geoDispatchService = geoDispatchService;
        this.sse = sse;
    }

    @PostMapping("/submit")
    public Map<String, Object> submitKyc(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String vendorRole = "service_supplier".equals(str(body.get("vendorRole"))) ? "service_supplier" : "seller";
        String kycId = "kyc_" + p.uid() + "_" + vendorRole;
        String docId = "doc_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);

        String dataUrl = str(body.get("documentDataUrl"));
        String mimeType = clamp(strOr(body.get("documentMimeType"), "image/jpeg").toLowerCase(Locale.ROOT), 80);
        String fileName = clamp(sanitizeFileName(strOr(body.get("documentFileName"), "government-proof")), 180);
        if (dataUrl.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Government proof document is required.");
        }
        if (!Set.of("image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf").contains(mimeType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only JPEG, PNG, WebP images or PDF documents are allowed for KYC.");
        }
        if (dataUrl.length() > 7_000_000) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "KYC document must be smaller than 5 MB.");
        }

        VendorKycDocumentEntity doc = new VendorKycDocumentEntity();
        doc.setDocumentId(docId);
        doc.setUserId(p.uid());
        doc.setVendorRole(vendorRole);
        doc.setFileName(fileName);
        doc.setMimeType(mimeType);
        doc.setDataUrl(dataUrl);
        doc.setSizeBytes(dataUrl.length());
        docRepo.save(doc);

        String proofNum = clamp(str(body.get("proofNumber")).toUpperCase(), 40);
        String secProofNum = clamp(str(body.get("secondaryProofNumber")).toUpperCase(), 40);

        VendorKycEntity rec = kycRepo.findById(kycId).orElseGet(VendorKycEntity::new);
        rec.setKycId(kycId);
        rec.setUserId(p.uid());
        rec.setUserEmail(clamp(p.email(), 160));
        rec.setVendorRole(vendorRole);
        rec.setBusinessName(clamp(strOr(body.get("businessName"), "Business"), 120));
        rec.setLegalName(clamp(strOr(body.get("legalName"), p.displayName()), 100));
        rec.setProofType(clamp(strOr(body.get("proofType"), "Aadhaar Card"), 40));
        rec.setProofNumber(proofNum);
        rec.setProofNumberMasked(clamp(mask(proofNum), 40));
        rec.setSecondaryProofType(clamp(str(body.get("secondaryProofType")), 40));
        rec.setSecondaryProofNumber(secProofNum);
        rec.setSecondaryProofNumberMasked(clamp(mask(secProofNum), 40));
        rec.setDocumentId(docId);
        rec.setDocumentFileName(fileName);
        rec.setDocumentMimeType(mimeType);
        rec.setDocumentSizeBytes(dataUrl.length());
        rec.setStatus("pending_review");
        rec.setReviewNote("");
        rec.setReviewedByEmail("");
        rec.setReviewedAt(null);
        rec.setSubmittedAt(Instant.now());

        VendorKycEntity saved = kycRepo.save(rec);
        setVendorOffline(p.uid(), vendorRole);
        sse.publish("kyc", null);
        sse.publish("admin", null);
        sse.publish("geo", null);
        return Map.of("ok", true, "record", saved);
    }

    @GetMapping("/me")
    public Map<String, Object> getMyKyc() {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        VendorKycEntity seller = kycRepo.findByUserIdAndVendorRole(p.uid(), "seller").orElse(null);
        VendorKycEntity supplier = kycRepo.findByUserIdAndVendorRole(p.uid(), "service_supplier").orElse(null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("seller", seller);
        out.put("service_supplier", supplier);
        return out;
    }

    @GetMapping("/submissions")
    public Map<String, Object> listAllSubmissions() {
        authHelper.requireAdmin();
        List<VendorKycEntity> subs = kycRepo.findAllByOrderByUpdatedAtDesc();
        Map<String, ServiceProviderEntity> providers = new LinkedHashMap<>();
        for (ServiceProviderEntity sp : spRepo.findAll()) providers.put(sp.getProviderId(), sp);
        Map<String, SellerPayoutAccountEntity> payouts = new LinkedHashMap<>();
        for (SellerPayoutAccountEntity pa : payoutRepo.findAll()) payouts.put(pa.getSellerId(), pa);

        return Map.of(
                "submissions", subs,
                "serviceProviders", providers,
                "payoutProfiles", payouts
        );
    }

    @GetMapping("/pending-count")
    public Map<String, Object> pendingCount() {
        authHelper.requireAdmin();
        return Map.of("count", kycRepo.countByStatus("pending_review"));
    }

    @GetMapping("/document/{documentId}")
    public ResponseEntity<byte[]> downloadDocument(@PathVariable String documentId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        var access = authHelper.resolveAccess(p);
        VendorKycDocumentEntity doc = docRepo.findById(documentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found."));
        if (!access.isAdmin() && !doc.getUserId().equals(p.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        String dataUrl = doc.getDataUrl();
        int comma = dataUrl.indexOf(',');
        String b64 = comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl;
        byte[] bytes = Base64.getDecoder().decode(b64);
        String safeName = sanitizeFileName(doc.getFileName());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(doc.getMimeType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + safeName + "\"")
                .header("X-Content-Type-Options", "nosniff")
                .body(bytes);
    }

    @PatchMapping("/{kycId}/review")
    public Map<String, Object> reviewKyc(@PathVariable String kycId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        VendorKycEntity rec = kycRepo.findById(kycId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "KYC record not found."));
        String decision = body.getOrDefault("decision", "verified");
        if (!"verified".equals(decision) && !"rejected".equals(decision)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Decision must be verified or rejected.");
        }
        rec.setStatus(decision);
        rec.setReviewNote(body.getOrDefault("reviewNote", ""));
        rec.setReviewedByEmail(p.email());
        rec.setReviewedAt(Instant.now());
        VendorKycEntity saved = kycRepo.save(rec);
        if ("rejected".equals(decision)) {
            setVendorOffline(rec.getUserId(), rec.getVendorRole());
        } else if ("verified".equals(decision)) {
            if ("service_supplier".equals(rec.getVendorRole())) {
                serviceMarketplaceService.activateProviderAfterApproval(rec.getUserId());
                geoDispatchService.ensureDeliveryBroadcastsForPendingDispatches();
                geoDispatchService.backfillOpenBroadcastsForVendor(rec.getUserId(), "service_provider");
                sse.publish("delivery", null);
            } else {
                geoDispatchService.activateSellerLocationAfterApproval(rec.getUserId());
            }
            sse.publish("orders", null);
        }
        sse.publish("kyc", rec.getUserId());
        sse.publish("admin", null);
        sse.publish("seller".equals(rec.getVendorRole()) ? "seller" : "services", rec.getUserId());
        sse.publish("geo", null);
        return Map.of("ok", true, "record", saved);
    }

    private void setVendorOffline(String userId, String vendorRole) {
        String locType = "service_supplier".equals(vendorRole) ? "service_provider" : "seller";
        vendorLocationRepo.findByVendorIdAndVendorType(userId, locType).ifPresent(loc -> {
            if (loc.getIsOnline()) {
                loc.setIsOnline(false);
                vendorLocationRepo.save(loc);
            }
        });
        if ("service_supplier".equals(vendorRole)) {
            spRepo.findById(userId).ifPresent(sp -> {
                if (sp.getIsOnline()) {
                    sp.setIsOnline(false);
                    spRepo.save(sp);
                }
            });
        }
    }

    private String mask(String raw) {
        if (raw == null || raw.isBlank()) return "";
        if (raw.length() <= 4) return raw;
        return "X".repeat(Math.min(10, raw.length() - 4)) + raw.substring(raw.length() - 4);
    }

    private String sanitizeFileName(String raw) {
        if (raw == null || raw.isBlank()) return "document";
        return raw.replaceAll("[^a-zA-Z0-9._\\-]", "_");
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private String clamp(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }
}
