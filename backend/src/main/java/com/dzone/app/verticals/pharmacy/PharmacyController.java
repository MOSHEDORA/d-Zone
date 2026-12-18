package com.dzone.app.verticals.pharmacy;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.verticals.shared.AbstractVerticalAppController;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/pharmacy")
public class PharmacyController extends AbstractVerticalAppController {

    public PharmacyController(VerticalAppSupportService support, AuthHelper authHelper) {
        super(support, authHelper);
    }

    @Override
    protected String verticalKey() { return "medicines"; }

    @Override
    protected String appName() { return "Health & Pharmacy Mini-App"; }

    @Override
    protected String itemsTable() { return "medicine_items"; }

    @Override
    protected String cartTable() { return "medicine_cart_items"; }

    @Override
    protected String ordersTable() { return "medicine_orders"; }
}
