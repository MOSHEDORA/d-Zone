package com.dzone.app.controller;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AdminRecordEntity;
import com.dzone.app.model.EmployeeEntity;
import com.dzone.app.repository.AdminRecordRepository;
import com.dzone.app.repository.EmployeeRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/access")
public class AccessController {

    private final AuthHelper authHelper;
    private final AdminRecordRepository adminRepo;
    private final EmployeeRepository employeeRepo;
    private final AppProperties properties;

    public AccessController(
            AuthHelper authHelper,
            AdminRecordRepository adminRepo,
            EmployeeRepository employeeRepo,
            AppProperties properties
    ) {
        this.authHelper = authHelper;
        this.adminRepo = adminRepo;
        this.employeeRepo = employeeRepo;
        this.properties = properties;
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMyAccess() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        AuthHelper.CallerAccess access = authHelper.resolveAccess(principal);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("email", principal.email());
        out.put("isAdmin", access.isAdmin());
        out.put("isPrimaryAdmin", access.isPrimaryAdmin());
        out.put("isEmployee", access.isEmployee());
        out.put("employeeRecord", access.employeeRecord());
        out.put("adminEmails", access.isAdmin() ? access.adminEmails() : List.of());
        return ResponseEntity.ok(out);
    }

    @PostMapping("/admins")
    public ResponseEntity<Map<String, Object>> addAdmin(@RequestBody Map<String, String> body) {
        authHelper.requireAdmin();
        String rawEmail = body.getOrDefault("email", "").trim().toLowerCase();
        if (rawEmail.isEmpty() || !rawEmail.contains("@") || rawEmail.length() > 160) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        if (!adminRepo.existsByEmailIgnoreCase(rawEmail)) {
            AdminRecordEntity rec = new AdminRecordEntity();
            rec.setEmail(rawEmail);
            rec.setPrimaryAdmin(rawEmail.equals(properties.getAccess().getPrimaryAdminEmail().trim().toLowerCase()));
            adminRepo.save(rec);
        }
        var access = authHelper.resolveAccess(authHelper.requirePrincipal());
        return ResponseEntity.ok(Map.of("ok", true, "adminEmails", access.adminEmails()));
    }

    @DeleteMapping("/admins")
    public ResponseEntity<Map<String, Object>> removeAdmin(@RequestBody Map<String, String> body) {
        authHelper.requireAdmin();
        String rawEmail = body.getOrDefault("email", "").trim().toLowerCase();
        String primary = properties.getAccess().getPrimaryAdminEmail().trim().toLowerCase();
        if (rawEmail.isEmpty() || rawEmail.equals(primary)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The primary owner admin email cannot be removed.");
        }
        adminRepo.findById(rawEmail).ifPresent(adminRepo::delete);
        var access = authHelper.resolveAccess(authHelper.requirePrincipal());
        return ResponseEntity.ok(Map.of("ok", true, "adminEmails", access.adminEmails()));
    }

    @PostMapping("/sync-employees")
    public ResponseEntity<Map<String, Object>> syncEmployees(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        Object rawList = body.get("employees");
        int count = 0;
        if (rawList instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    Object emailObj = map.get("email");
                    if (emailObj == null) continue;
                    String email = String.valueOf(emailObj).trim().toLowerCase();
                    if (!email.contains("@")) continue;
                    String empId = map.get("employeeId") != null ? String.valueOf(map.get("employeeId")) : "emp_" + email.hashCode();
                    EmployeeEntity emp = employeeRepo.findById(empId).orElseGet(EmployeeEntity::new);
                    emp.setEmployeeId(empId);
                    emp.setEmail(email);
                    emp.setFullName(strOr(map.get("fullName"), email));
                    emp.setRoleTitle(strOr(map.get("roleTitle"), "Support Associate"));
                    emp.setDepartment(strOr(map.get("department"), "Customer Support"));
                    emp.setStatus(strOr(map.get("status"), "active"));
                    emp.setJoinedDate(strOr(map.get("joinedDate"), "2026-01-01"));
                    emp.setPhone(strOr(map.get("phone"), ""));
                    emp.setNotes(strOr(map.get("notes"), ""));
                    employeeRepo.save(emp);
                    count++;
                }
            }
        }
        return ResponseEntity.ok(Map.of("ok", true, "syncedCount", count));
    }

    private String strOr(Object val, String fallback) {
        if (val == null) return fallback;
        String s = String.valueOf(val).trim();
        return s.isEmpty() ? fallback : s;
    }
}
