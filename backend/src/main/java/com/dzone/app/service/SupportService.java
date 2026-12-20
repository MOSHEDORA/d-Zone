package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class SupportService {

    private static final Map<String, int[]> SLA_MINUTES = Map.of(
            "urgent", new int[]{15, 120},
            "high", new int[]{60, 360},
            "medium", new int[]{240, 1440},
            "low", new int[]{480, 2880}
    );

    private final SupportTicketRepository ticketRepo;
    private final SupportAttachmentRepository attachmentRepo;
    private final AssistedOrderRepository assistedOrderRepo;
    private final EmployeeRepository employeeRepo;
    private final AdminRecordRepository adminRepo;
    private final RealtimeEventService sse;
    private final AppProperties properties;
    private final CatalogMlService catalogMlService;
    private final ServiceRegionService serviceRegionService;

    public SupportService(
            SupportTicketRepository ticketRepo,
            SupportAttachmentRepository attachmentRepo,
            AssistedOrderRepository assistedOrderRepo,
            EmployeeRepository employeeRepo,
            AdminRecordRepository adminRepo,
            RealtimeEventService sse,
            AppProperties properties,
            CatalogMlService catalogMlService,
            ServiceRegionService serviceRegionService
    ) {
        this.ticketRepo = ticketRepo;
        this.attachmentRepo = attachmentRepo;
        this.assistedOrderRepo = assistedOrderRepo;
        this.employeeRepo = employeeRepo;
        this.adminRepo = adminRepo;
        this.sse = sse;
        this.properties = properties;
        this.catalogMlService = catalogMlService;
        this.serviceRegionService = serviceRegionService;
    }

    public Map<String, Object> listTickets(AuthUserPrincipal principal, AuthHelper.CallerAccess access, String scope) {
        if ("all".equalsIgnoreCase(scope)) {
            if (!access.isAdmin() && !access.isEmployee()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Employee or Admin access required.");
            }
            List<SupportTicketEntity> all = ticketRepo.findAllByOrderByUpdatedAtDesc();
            List<Map<String, Object>> enriched = all.stream().map(t -> toTicketDto(t, true)).toList();
            return Map.of(
                    "tickets", enriched,
                    "slaSummary", computeSlaSummary(all),
                    "staffRoster", buildStaffRoster()
            );
        }

        List<SupportTicketEntity> mine = ticketRepo.findByCustomerIdOrderByUpdatedAtDesc(principal.uid());
        List<Map<String, Object>> sanitized = mine.stream().map(t -> toTicketDto(t, false)).toList();
        return Map.of(
                "tickets", sanitized,
                "slaSummary", computeSlaSummary(mine),
                "staffRoster", List.of()
        );
    }

    @Transactional
    public Map<String, Object> createTicket(AuthUserPrincipal principal, AuthHelper.CallerAccess access, Map<String, Object> body) {
        String category = strOr(body.get("category"), "General Inquiry");
        String priority = strOr(body.get("priority"), "medium").toLowerCase();
        if (!SLA_MINUTES.containsKey(priority)) priority = "medium";
        String subject = clamp(str(body.get("subject")), 140);
        String description = clamp(str(body.get("description")), 2000);
        if (subject.length() < 4 || description.length() < 10) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Subject (4+ chars) and description (10+ chars) are required.");
        }

        boolean onBehalf = Boolean.TRUE.equals(body.get("onBehalfOfCustomer")) && (access.isAdmin() || access.isEmployee());
        String ticketId = "tkt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        String ticketNumber = "TKT-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase();
        Instant now = Instant.now();
        int[] sla = SLA_MINUTES.get(priority);

        SupportTicketEntity t = new SupportTicketEntity();
        t.setTicketId(ticketId);
        t.setTicketNumber(ticketNumber);
        t.setCustomerId(onBehalf ? "cust_" + Math.abs(strOr(body.get("customerEmail"), principal.email()).hashCode()) : principal.uid());
        t.setCustomerName(clamp(onBehalf ? strOr(body.get("customerName"), "Customer") : principal.displayName(), 80));
        t.setCustomerEmail(clamp(onBehalf ? strOr(body.get("customerEmail"), principal.email()) : principal.email(), 160));
        t.setCustomerPhone(clamp(str(body.get("customerPhone")), 24));
        t.setCategory(category);
        t.setPriority(priority);
        t.setStatus(onBehalf ? "in_progress" : "open");
        if (onBehalf) t.setFirstRespondedAt(now);
        t.setSubject(subject);
        t.setDescription(description);
        t.setReferenceType(strOr(body.get("referenceType"), "none"));
        t.setReferenceId(clamp(str(body.get("referenceId")), 128));
        t.setReferenceLabel(clamp(str(body.get("referenceLabel")), 140));
        t.setCreatedByRole(access.isAdmin() && onBehalf ? "admin" : access.isEmployee() && onBehalf ? "employee" : "customer");
        t.setFirstResponseDueAt(now.plus(sla[0], ChronoUnit.MINUTES));
        t.setResolutionDueAt(now.plus(sla[1], ChronoUnit.MINUTES));

        String desk = strOr(body.get("orderDesk"), "general").toLowerCase();
        if ("general".equals(desk)) {
            if ("Medicine Prescription Order".equals(category)) desk = "medicines";
            else if ("Kirana Item List Order".equals(category)) desk = "kirana";
        }
        t.setOrderDesk(desk);
        if ("medicines".equals(desk)) t.setRoutedDeskLabel("Pharmacy & Medicines Desk");
        else if ("kirana".equals(desk)) t.setRoutedDeskLabel("Kirana & Grocery Desk");
        else t.setRoutedDeskLabel("General Customer Support");

        if (body.get("deliveryDetails") instanceof Map<?, ?> dd) {
            Map<String, Object> ddMap = new LinkedHashMap<>();
            dd.forEach((k, v) -> ddMap.put(String.valueOf(k), v));
            t.setDeliveryDetails(ddMap);
            t.setCallConfirmation(new LinkedHashMap<>(Map.of(
                    "status", "pending_call",
                    "attemptCount", 0,
                    "confirmedByName", "",
                    "callNotes", ""
            )));
        }

        List<Map<String, Object>> attMetas = new ArrayList<>();
        if (body.get("attachments") instanceof List<?> rawAtts) {
            for (Object obj : rawAtts) {
                if (obj instanceof Map<?, ?> m) {
                    String dataUrl = str(m.get("dataUrl"));
                    if (dataUrl.isBlank()) continue;
                    String attId = "att_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
                    SupportAttachmentEntity att = new SupportAttachmentEntity();
                    att.setAttachmentId(attId);
                    att.setTicketId(ticketId);
                    att.setCustomerId(t.getCustomerId());
                    att.setFileName(clamp(strOr(m.get("fileName"), "attachment"), 180));
                    att.setMimeType(clamp(strOr(m.get("mimeType"), "application/octet-stream"), 80));
                    att.setDataUrl(dataUrl);
                    att.setSizeBytes(dataUrl.length());
                    attachmentRepo.save(att);

                    attMetas.add(Map.of(
                            "attachmentId", attId,
                            "fileName", att.getFileName(),
                            "mimeType", att.getMimeType(),
                            "sizeBytes", att.getSizeBytes(),
                            "uploadedAt", now.toString()
                    ));
                }
            }
        }
        t.setAttachments(attMetas);
        t.setAuditLog(new ArrayList<>(List.of(Map.of(
                "at", now.toString(),
                "actorName", principal.displayName(),
                "actorRole", t.getCreatedByRole(),
                "action", "Ticket Created",
                "note", "Ticket " + ticketNumber + " opened under " + priority.toUpperCase() + " SLA."
        ))));

        SupportTicketEntity saved = ticketRepo.save(t);
        try {
            String signalType = category.toLowerCase().contains("suggest") || category.toLowerCase().contains("feedback")
                    ? "suggestion"
                    : "support_question";
            catalogMlService.recordSignal(signalType, subject + " · " + description, "", null, t.getCustomerEmail(), "support_desk");
        } catch (Exception ignored) {}
        sse.publish("support", null);
        return toTicketDto(saved, access.isAdmin() || access.isEmployee());
    }

    public Map<String, Object> postMessage(AuthUserPrincipal principal, AuthHelper.CallerAccess access, String ticketId, String bodyText, boolean isInternal) {
        SupportTicketEntity t = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket not found."));
        boolean isStaff = access.isAdmin() || access.isEmployee();
        if (!isStaff && !t.getCustomerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        if (bodyText == null || bodyText.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message cannot be empty.");
        }

        Instant now = Instant.now();
        String senderRole = access.isAdmin() ? "admin" : access.isEmployee() ? "employee" : "customer";
        boolean internalFlag = isStaff && isInternal;

        List<Map<String, Object>> msgs = new ArrayList<>(t.getMessages());
        msgs.add(Map.of(
                "messageId", "msg_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12),
                "senderId", principal.uid(),
                "senderName", principal.displayName(),
                "senderEmail", principal.email(),
                "senderRole", senderRole,
                "body", clamp(bodyText.trim(), 2000),
                "isInternal", internalFlag,
                "createdAt", now.toString()
        ));
        t.setMessages(msgs);

        if (isStaff && !internalFlag && t.getFirstRespondedAt() == null) {
            t.setFirstRespondedAt(now);
            if ("open".equals(t.getStatus())) t.setStatus("in_progress");
        }
        SupportTicketEntity saved = ticketRepo.save(t);
        if (!internalFlag) {
            try {
                catalogMlService.recordSignal("question", bodyText.trim(), "", null, principal.email(), "support_desk");
            } catch (Exception ignored) {}
        }
        sse.publish("support", null);
        return toTicketDto(saved, isStaff);
    }

    public Map<String, Object> updateTicket(AuthUserPrincipal principal, AuthHelper.CallerAccess access, String ticketId, Map<String, Object> body) {
        SupportTicketEntity t = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket not found."));
        boolean isStaff = access.isAdmin() || access.isEmployee();
        if (!isStaff && !t.getCustomerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }

        Instant now = Instant.now();
        List<Map<String, Object>> audit = new ArrayList<>(t.getAuditLog());

        if (Boolean.TRUE.equals(body.get("customerReopen"))) {
            t.setStatus("open");
            t.setResolvedAt(null);
            t.setClosedAt(null);
            t.setReopenCount(t.getReopenCount() + 1);
            audit.add(Map.of("at", now.toString(), "actorName", principal.displayName(), "actorRole", "customer", "action", "Ticket Reopened", "note", strOr(body.get("reopenNote"), "Reopened by customer")));
        }
        if (body.get("customerRating") instanceof Number n) {
            t.setCustomerRating(Math.max(1, Math.min(5, n.intValue())));
        }
        if (body.containsKey("customerFeedback")) {
            t.setCustomerFeedback(clamp(str(body.get("customerFeedback")), 500));
        }

        if (isStaff) {
            if (body.containsKey("status")) {
                String st = str(body.get("status"));
                t.setStatus(st);
                if ("resolved".equals(st) && t.getResolvedAt() == null) t.setResolvedAt(now);
                if ("closed".equals(st) && t.getClosedAt() == null) t.setClosedAt(now);
                audit.add(Map.of("at", now.toString(), "actorName", principal.displayName(), "actorRole", access.isAdmin() ? "admin" : "employee", "action", "Status Updated", "note", "Moved to " + st));
            }
            if (body.containsKey("priority")) {
                String pr = str(body.get("priority")).toLowerCase();
                if (SLA_MINUTES.containsKey(pr)) t.setPriority(pr);
            }
            if (body.containsKey("assignedToEmail")) t.setAssignedToEmail(clamp(str(body.get("assignedToEmail")), 160));
            if (body.containsKey("assignedToName")) t.setAssignedToName(clamp(str(body.get("assignedToName")), 80));
            if (body.containsKey("resolutionSummary")) t.setResolutionSummary(clamp(str(body.get("resolutionSummary")), 1000));
            if (body.containsKey("slaBreachReason")) t.setSlaBreachReason(clamp(str(body.get("slaBreachReason")), 400));
            if (body.containsKey("escalationReason")) t.setEscalationReason(clamp(str(body.get("escalationReason")), 400));
        }

        t.setAuditLog(audit);
        SupportTicketEntity saved = ticketRepo.save(t);
        if (body.get("customerRating") instanceof Number || (body.containsKey("customerFeedback") && !str(body.get("customerFeedback")).isBlank())) {
            try {
                String fb = str(body.get("customerFeedback"));
                Integer rt = body.get("customerRating") instanceof Number n ? Math.max(1, Math.min(5, n.intValue())) : null;
                catalogMlService.recordSignal("feedback", fb.isBlank() ? "Support feedback rating " + rt + "/5" : fb, "", rt, t.getCustomerEmail(), "support_feedback");
            } catch (Exception ignored) {}
        }
        sse.publish("support", null);
        return toTicketDto(saved, isStaff);
    }

    public Map<String, Object> updateCallConfirmation(AuthUserPrincipal principal, String ticketId, Map<String, Object> body) {
        SupportTicketEntity t = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket not found."));
        String status = strOr(body.get("status"), "pending_call");
        String notes = clamp(str(body.get("callNotes")), 300);
        Map<String, Object> cc = t.getCallConfirmation() != null ? new LinkedHashMap<>(t.getCallConfirmation()) : new LinkedHashMap<>();
        int prevAttempts = cc.get("attemptCount") instanceof Number n ? n.intValue() : 0;
        String nowStr = Instant.now().toString();
        cc.put("status", status);
        cc.put("attemptCount", prevAttempts + 1);
        cc.put("lastCallAt", nowStr);
        if ("confirmed".equals(status)) cc.put("confirmedAt", nowStr);
        cc.put("confirmedByName", principal.displayName());
        cc.put("callNotes", notes);
        t.setCallConfirmation(cc);
        SupportTicketEntity saved = ticketRepo.save(t);
        sse.publish("support", null);
        return toTicketDto(saved, true);
    }

    @Transactional
    public Map<String, Object> placeAssistedOrder(AuthUserPrincipal principal, String ticketId, Map<String, Object> body) {
        SupportTicketEntity t = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket not found."));

        List<Map<String, Object>> items = new ArrayList<>();
        double subtotal = 0;
        if (body.get("items") instanceof List<?> rawItems) {
            for (Object o : rawItems) {
                if (o instanceof Map<?, ?> m) {
                    int qty = Math.max(1, m.get("quantity") instanceof Number n ? n.intValue() : 1);
                    double unit = Math.max(0, m.get("unitPrice") instanceof Number n ? n.doubleValue() : 0);
                    double lineTotal = Math.round(qty * unit * 100.0) / 100.0;
                    subtotal += lineTotal;
                    Map<String, Object> it = new LinkedHashMap<>();
                    it.put("itemId", "itm_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
                    it.put("productId", str(m.get("productId")));
                    it.put("title", clamp(strOr(m.get("title"), "Item"), 120));
                    it.put("brandOrPack", clamp(strOr(m.get("brandOrPack"), "Standard"), 80));
                    it.put("quantity", qty);
                    it.put("unitPrice", unit);
                    it.put("lineTotal", lineTotal);
                    items.add(it);
                }
            }
        }
        double deliveryFee = body.get("deliveryFee") instanceof Number n ? Math.max(0, n.doubleValue()) : 0;
        double total = Math.round((subtotal + deliveryFee) * 100.0) / 100.0;

        String orderId = "aord_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        String orderNumber = "AST-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase();

        AssistedOrderEntity ao = new AssistedOrderEntity();
        ao.setOrderId(orderId);
        ao.setOrderNumber(orderNumber);
        ao.setTicketId(t.getTicketId());
        ao.setTicketNumber(t.getTicketNumber());
        ao.setDesk("kirana".equals(t.getOrderDesk()) ? "kirana" : "medicines");
        ao.setCustomerId(t.getCustomerId());
        ao.setCustomerName(t.getCustomerName());
        ao.setCustomerEmail(t.getCustomerEmail());
        ao.setCustomerPhone(clamp(strOr(body.get("customerPhone"), t.getCustomerPhone()), 24));
        ao.setShippingAddress(clamp(str(body.get("shippingAddress")), 200));
        String assistedCity = clamp(str(body.get("shippingCity")), 80);
        String assistedPin = clamp(str(body.get("shippingPostalCode")), 16);
        serviceRegionService.assertServiceable(assistedCity, assistedPin);
        ao.setShippingCity(assistedCity);
        ao.setShippingPostalCode(assistedPin);
        ao.setPaymentMethod(clamp(strOr(body.get("paymentMethod"), "COD"), 16));
        ao.setItems(items);
        ao.setSubtotal(subtotal);
        ao.setDeliveryFee(deliveryFee);
        ao.setTotalAmount(total);
        ao.setStatus("placed");
        ao.setFulfillmentNotes(clamp(str(body.get("fulfillmentNotes")), 300));
        ao.setPlacedByEmail(principal.email());
        ao.setPlacedByName(principal.displayName());
        AssistedOrderEntity savedOrder = assistedOrderRepo.save(ao);

        t.setAssistedOrderId(orderId);
        t.setStatus("in_progress");
        SupportTicketEntity savedTicket = ticketRepo.save(t);
        sse.publish("support", null);
        return Map.of("ticket", toTicketDto(savedTicket, true), "order", savedOrder);
    }

    public Map<String, Object> toTicketDto(SupportTicketEntity t, boolean isStaff) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("ticketId", t.getTicketId());
        dto.put("ticketNumber", t.getTicketNumber());
        dto.put("customerId", t.getCustomerId());
        dto.put("customerName", t.getCustomerName());
        dto.put("customerEmail", t.getCustomerEmail());
        dto.put("customerPhone", t.getCustomerPhone());
        dto.put("category", t.getCategory());
        dto.put("priority", t.getPriority());
        dto.put("status", t.getStatus());
        dto.put("subject", t.getSubject());
        dto.put("description", t.getDescription());
        dto.put("referenceType", t.getReferenceType());
        dto.put("referenceId", t.getReferenceId());
        dto.put("referenceLabel", t.getReferenceLabel());
        dto.put("createdByRole", t.getCreatedByRole());
        dto.put("assignedToEmail", t.getAssignedToEmail());
        dto.put("assignedToName", t.getAssignedToName());
        dto.put("firstResponseDueAt", t.getFirstResponseDueAt().toString());
        dto.put("firstRespondedAt", t.getFirstRespondedAt() != null ? t.getFirstRespondedAt().toString() : null);
        dto.put("resolutionDueAt", t.getResolutionDueAt().toString());
        dto.put("resolvedAt", t.getResolvedAt() != null ? t.getResolvedAt().toString() : null);
        dto.put("closedAt", t.getClosedAt() != null ? t.getClosedAt().toString() : null);
        dto.put("slaBreachReason", t.getSlaBreachReason());
        dto.put("escalationReason", t.getEscalationReason());
        dto.put("resolutionSummary", t.getResolutionSummary());
        dto.put("reopenCount", t.getReopenCount());
        dto.put("customerRating", t.getCustomerRating());
        dto.put("customerFeedback", t.getCustomerFeedback());
        dto.put("orderDesk", t.getOrderDesk());
        dto.put("routedDeskLabel", t.getRoutedDeskLabel());
        dto.put("attachments", t.getAttachments());
        dto.put("deliveryDetails", t.getDeliveryDetails());
        dto.put("callConfirmation", t.getCallConfirmation());
        if (t.getAssistedOrderId() != null && !t.getAssistedOrderId().isBlank()) {
            dto.put("assistedOrder", assistedOrderRepo.findById(t.getAssistedOrderId()).orElse(null));
        } else {
            dto.put("assistedOrder", null);
        }
        List<Map<String, Object>> msgs = isStaff
                ? t.getMessages()
                : t.getMessages().stream().filter(m -> !Boolean.TRUE.equals(m.get("isInternal"))).toList();
        dto.put("messages", msgs);
        dto.put("auditLog", t.getAuditLog());
        dto.put("createdAt", t.getCreatedAt().toString());
        dto.put("updatedAt", t.getUpdatedAt().toString());
        return dto;
    }

    private Map<String, Object> computeSlaSummary(List<SupportTicketEntity> tickets) {
        long nowMs = System.currentTimeMillis();
        int open = 0, inProg = 0, waiting = 0, esc = 0, resolved = 0, closed = 0;
        int activeBreached = 0, totalViolations = 0, frViol = 0, resViol = 0, atRisk = 0;
        long sumResMins = 0;
        int resSamples = 0;

        for (SupportTicketEntity t : tickets) {
            switch (t.getStatus()) {
                case "open" -> open++;
                case "in_progress" -> inProg++;
                case "waiting_customer" -> waiting++;
                case "escalated" -> esc++;
                case "resolved" -> resolved++;
                case "closed" -> closed++;
            }
            long frDue = t.getFirstResponseDueAt().toEpochMilli();
            long resDue = t.getResolutionDueAt().toEpochMilli();
            long frCheck = t.getFirstRespondedAt() != null ? t.getFirstRespondedAt().toEpochMilli() : nowMs;
            long resCheck = t.getResolvedAt() != null ? t.getResolvedAt().toEpochMilli() : nowMs;
            boolean frB = frCheck > frDue;
            boolean resB = resCheck > resDue;
            boolean isTerm = "resolved".equals(t.getStatus()) || "closed".equals(t.getStatus());
            if (frB) frViol++;
            if (resB) resViol++;
            if (frB || resB) {
                totalViolations++;
                if (!isTerm) activeBreached++;
            } else if (!isTerm) {
                int[] pol = SLA_MINUTES.getOrDefault(t.getPriority(), new int[]{240, 1440});
                long rem = t.getFirstRespondedAt() == null ? (frDue - nowMs) : (resDue - nowMs);
                long win = (t.getFirstRespondedAt() == null ? pol[0] : pol[1]) * 60_000L;
                if (rem <= win * 0.25) atRisk++;
            }
            if (t.getResolvedAt() != null) {
                sumResMins += Math.max(0, (t.getResolvedAt().toEpochMilli() - t.getCreatedAt().toEpochMilli()) / 60_000L);
                resSamples++;
            }
        }
        int total = tickets.size();
        int compliance = total == 0 ? 100 : Math.max(0, (int) Math.round(((double) (total - totalViolations) / total) * 100.0));
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalTickets", total);
        summary.put("openCount", open);
        summary.put("inProgressCount", inProg);
        summary.put("waitingCustomerCount", waiting);
        summary.put("escalatedCount", esc);
        summary.put("resolvedCount", resolved);
        summary.put("closedCount", closed);
        summary.put("activeBreachedCount", activeBreached);
        summary.put("totalViolationsCount", totalViolations);
        summary.put("firstResponseViolations", frViol);
        summary.put("resolutionViolations", resViol);
        summary.put("atRiskCount", atRisk);
        summary.put("slaComplianceRate", compliance);
        summary.put("avgResolutionMinutes", resSamples > 0 ? Math.round((double) sumResMins / resSamples) : 0);
        return summary;
    }

    private List<Map<String, String>> buildStaffRoster() {
        Map<String, Map<String, String>> roster = new LinkedHashMap<>();
        for (EmployeeEntity emp : employeeRepo.findAll()) {
            if ("active".equalsIgnoreCase(emp.getStatus()) && emp.getEmail() != null) {
                String em = emp.getEmail().toLowerCase();
                roster.put(em, Map.of("email", em, "name", emp.getFullName(), "department", emp.getDepartment()));
            }
        }
        String primary = properties.getAccess().getPrimaryAdminEmail().trim().toLowerCase();
        if (!primary.isBlank() && !roster.containsKey(primary)) {
            roster.put(primary, Map.of("email", primary, "name", "Platform Admin", "department", "Admin Desk"));
        }
        for (AdminRecordEntity a : adminRepo.findAll()) {
            String em = a.getEmail().toLowerCase();
            roster.putIfAbsent(em, Map.of("email", em, "name", em, "department", "Admin Desk"));
        }
        return new ArrayList<>(roster.values());
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
}
