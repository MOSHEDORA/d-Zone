package com.dzone.app.security;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AdminRecordEntity;
import com.dzone.app.model.EmployeeEntity;
import com.dzone.app.model.VendorKycEntity;
import com.dzone.app.repository.AdminRecordRepository;
import com.dzone.app.repository.EmployeeRepository;
import com.dzone.app.repository.VendorKycRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.util.*;

@Component
public class AuthHelper {

    private final AdminRecordRepository adminRepo;
    private final EmployeeRepository employeeRepo;
    private final VendorKycRepository vendorKycRepo;
    private final AppProperties properties;

    public AuthHelper(
            AdminRecordRepository adminRepo,
            EmployeeRepository employeeRepo,
            VendorKycRepository vendorKycRepo,
            AppProperties properties
    ) {
        this.adminRepo = adminRepo;
        this.employeeRepo = employeeRepo;
        this.vendorKycRepo = vendorKycRepo;
        this.properties = properties;
    }

    public record CallerAccess(
            boolean isAdmin,
            boolean isPrimaryAdmin,
            boolean isEmployee,
            EmployeeEntity employeeRecord,
            List<String> adminEmails
    ) {}

    public AuthUserPrincipal requirePrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthUserPrincipal principal)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required.");
        }
        return principal;
    }

    public Optional<AuthUserPrincipal> optionalPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public CallerAccess resolveAccess(AuthUserPrincipal principal) {
        String email = principal.email() == null ? "" : principal.email().trim().toLowerCase();
        String primary = properties.getAccess().getPrimaryAdminEmail().trim().toLowerCase();

        Set<String> admins = new LinkedHashSet<>();
        if (!primary.isBlank()) admins.add(primary);
        if (properties.getAccess().getAdditionalAdminEmails() != null) {
            for (String extra : properties.getAccess().getAdditionalAdminEmails().split(",")) {
                String clean = extra.trim().toLowerCase();
                if (!clean.isBlank()) admins.add(clean);
            }
        }
        for (AdminRecordEntity rec : adminRepo.findAll()) {
            if (rec.getEmail() != null && !rec.getEmail().isBlank()) {
                admins.add(rec.getEmail().trim().toLowerCase());
            }
        }

        boolean isPrimaryAdmin = !email.isBlank() && email.equals(primary);
        boolean isAdmin = !email.isBlank() && admins.contains(email);

        EmployeeEntity emp = null;
        if (!email.isBlank()) {
            emp = employeeRepo.findFirstByEmailIgnoreCase(email).orElse(null);
        }
        boolean isEmployee = isAdmin || (emp != null && !"inactive".equalsIgnoreCase(emp.getStatus()));

        return new CallerAccess(isAdmin, isPrimaryAdmin, isEmployee, emp, new ArrayList<>(admins));
    }

    public CallerAccess requireAdmin() {
        AuthUserPrincipal principal = requirePrincipal();
        CallerAccess access = resolveAccess(principal);
        if (!access.isAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin access required.");
        }
        return access;
    }

    public boolean isPrimaryAdminEmail(String email) {
        if (email == null || email.isBlank()) return false;
        String primary = properties.getAccess().getPrimaryAdminEmail();
        if (primary == null || primary.isBlank()) return false;
        return email.trim().equalsIgnoreCase(primary.trim());
    }

    public CallerAccess requireStaff() {
        AuthUserPrincipal principal = requirePrincipal();
        CallerAccess access = resolveAccess(principal);
        if (!access.isAdmin() && !access.isEmployee()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Employee or Admin access required.");
        }
        return access;
    }

    public boolean isVerifiedVendor(String userId, String vendorRole) {
        if (userId == null || userId.isBlank() || vendorRole == null || vendorRole.isBlank()) return false;
        return vendorKycRepo.findByUserIdAndVendorRole(userId, vendorRole)
                .map(VendorKycEntity::getStatus)
                .map(s -> "verified".equalsIgnoreCase(s))
                .orElse(false);
    }

    public boolean isVerifiedDeliveryPartner(String userId) {
        return isVerifiedVendor(userId, "service_supplier");
    }

    public void requireVerifiedSeller(String userId) {
        if (!isVerifiedVendor(userId, "seller")) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Admin approval required. Please submit your Government Proof (KYC) and wait for Admin approval before selling products."
            );
        }
    }

    public void requireVerifiedServiceSupplier(String userId) {
        if (!isVerifiedVendor(userId, "service_supplier")) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Admin approval required. Please submit your Government Proof (KYC) and wait for Admin approval before offering services or going online."
            );
        }
    }

    public boolean isDeliveryAuthorized(AuthUserPrincipal principal) {
        if (principal == null) return false;
        CallerAccess access = resolveAccess(principal);
        return access.isAdmin() || access.isEmployee() || isVerifiedDeliveryPartner(principal.uid());
    }

    public CallerAccess requireDeliveryAuthorized() {
        AuthUserPrincipal principal = requirePrincipal();
        CallerAccess access = resolveAccess(principal);
        if (!access.isAdmin() && !access.isEmployee() && !isVerifiedDeliveryPartner(principal.uid())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Employee, Admin, or KYC-verified Delivery Partner access required."
            );
        }
        return access;
    }
}
