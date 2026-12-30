package com.dzone.app.controller;

import com.dzone.app.model.AssistedOrderEntity;
import com.dzone.app.model.SupportAttachmentEntity;
import com.dzone.app.model.SupportTicketEntity;
import com.dzone.app.repository.AssistedOrderRepository;
import com.dzone.app.repository.SupportAttachmentRepository;
import com.dzone.app.repository.SupportTicketRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.SupportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Base64;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/support")
public class SupportController {

    private final SupportService supportService;
    private final AuthHelper authHelper;
    private final SupportAttachmentRepository attachmentRepo;
    private final AssistedOrderRepository assistedOrderRepo;
    private final SupportTicketRepository ticketRepo;
    private final RealtimeEventService sse;

    public SupportController(
            SupportService supportService,
            AuthHelper authHelper,
            SupportAttachmentRepository attachmentRepo,
            AssistedOrderRepository assistedOrderRepo,
            SupportTicketRepository ticketRepo,
            RealtimeEventService sse
    ) {
        this.supportService = supportService;
        this.authHelper = authHelper;
        this.attachmentRepo = attachmentRepo;
        this.assistedOrderRepo = assistedOrderRepo;
        this.ticketRepo = ticketRepo;
        this.sse = sse;
    }

    @GetMapping("/tickets")
    public Map<String, Object> listTickets(@RequestParam(defaultValue = "mine") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return supportService.listTickets(p, authHelper.resolveAccess(p), scope);
    }

    @PostMapping("/tickets")
    public Map<String, Object> createTicket(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("ticket", supportService.createTicket(p, authHelper.resolveAccess(p), body));
    }

    @PostMapping("/tickets/{ticketId}/messages")
    public Map<String, Object> postMessage(@PathVariable String ticketId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String msg = String.valueOf(body.getOrDefault("body", ""));
        boolean isInternal = Boolean.TRUE.equals(body.get("isInternal"));
        return Map.of("ticket", supportService.postMessage(p, authHelper.resolveAccess(p), ticketId, msg, isInternal));
    }

    @PatchMapping("/tickets/{ticketId}")
    public Map<String, Object> updateTicket(@PathVariable String ticketId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("ticket", supportService.updateTicket(p, authHelper.resolveAccess(p), ticketId, body));
    }

    @PostMapping("/tickets/{ticketId}/call-confirmation")
    public Map<String, Object> updateCallConfirmation(@PathVariable String ticketId, @RequestBody Map<String, Object> body) {
        authHelper.requireStaff();
        return Map.of("ticket", supportService.updateCallConfirmation(authHelper.requirePrincipal(), ticketId, body));
    }

    @PostMapping("/tickets/{ticketId}/place-order")
    public Map<String, Object> placeAssistedOrder(@PathVariable String ticketId, @RequestBody Map<String, Object> body) {
        authHelper.requireStaff();
        return supportService.placeAssistedOrder(authHelper.requirePrincipal(), ticketId, body);
    }

    @GetMapping("/attachments/{attachmentId}")
    public ResponseEntity<byte[]> getAttachment(@PathVariable String attachmentId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        var access = authHelper.resolveAccess(p);
        SupportAttachmentEntity att = attachmentRepo.findById(attachmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attachment not found."));
        if (!access.isAdmin() && !access.isEmployee() && !att.getCustomerId().equals(p.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        String dataUrl = att.getDataUrl();
        int comma = dataUrl.indexOf(',');
        String base64 = comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl;
        byte[] bytes = Base64.getDecoder().decode(base64);
        String safeName = att.getFileName() == null ? "attachment" : att.getFileName().replaceAll("[^a-zA-Z0-9._\\-]", "_");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(att.getMimeType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + safeName + "\"")
                .header("X-Content-Type-Options", "nosniff")
                .body(bytes);
    }

    @GetMapping("/assisted-orders")
    public Map<String, Object> listAssistedOrders(@RequestParam(defaultValue = "mine") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        if ("all".equalsIgnoreCase(scope)) {
            authHelper.requireStaff();
            return Map.of("orders", assistedOrderRepo.findAllByOrderByCreatedAtDesc());
        }
        return Map.of("orders", assistedOrderRepo.findByCustomerIdOrderByCreatedAtDesc(p.uid()));
    }

    @PatchMapping("/assisted-orders/{orderId}")
    public Map<String, Object> updateAssistedOrder(@PathVariable String orderId, @RequestBody Map<String, String> body) {
        authHelper.requireStaff();
        AssistedOrderEntity ao = assistedOrderRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Assisted order not found."));
        if (body.containsKey("status")) {
            String next = String.valueOf(body.get("status")).trim().toLowerCase();
            if (!java.util.Set.of("placed", "confirmed", "packed", "out_for_delivery", "shipped", "delivered", "cancelled", "returning_to_seller", "returned_to_seller").contains(next)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid assisted order status: " + next);
            }
            ao.setStatus(next);
        }
        if (body.containsKey("trackingCode")) ao.setTrackingCode(body.get("trackingCode"));
        if (body.containsKey("fulfillmentNotes")) ao.setFulfillmentNotes(body.get("fulfillmentNotes"));
        AssistedOrderEntity saved = assistedOrderRepo.save(ao);

        SupportTicketEntity ticket = ticketRepo.findById(ao.getTicketId()).orElse(null);
        sse.publish("support", null);
        return Map.of("order", saved, "ticket", ticket != null ? supportService.toTicketDto(ticket, true) : null);
    }
}
