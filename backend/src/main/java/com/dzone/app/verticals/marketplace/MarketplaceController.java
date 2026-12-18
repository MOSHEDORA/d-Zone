package com.dzone.app.verticals.marketplace;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.verticals.shared.AbstractVerticalAppController;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/marketplace")
public class MarketplaceController extends AbstractVerticalAppController {

    public MarketplaceController(VerticalAppSupportService support, AuthHelper authHelper) {
        super(support, authHelper);
    }

    @Override
    protected String verticalKey() { return "marketplace"; }

    @Override
    protected String appName() { return "DZone Marketplace Mini-App"; }

    @Override
    protected String itemsTable() { return "marketplace_other_items"; }

    @Override
    protected String cartTable() { return "marketplace_cart_items"; }

    @Override
    protected String ordersTable() { return "marketplace_orders"; }
}
