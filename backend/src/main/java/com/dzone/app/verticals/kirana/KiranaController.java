package com.dzone.app.verticals.kirana;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.verticals.shared.AbstractVerticalAppController;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/kirana")
public class KiranaController extends AbstractVerticalAppController {

    public KiranaController(VerticalAppSupportService support, AuthHelper authHelper) {
        super(support, authHelper);
    }

    @Override
    protected String verticalKey() { return "kirana"; }

    @Override
    protected String appName() { return "Groceries & Kirana Mini-App"; }

    @Override
    protected String itemsTable() { return "kirana_items"; }

    @Override
    protected String cartTable() { return "kirana_cart_items"; }

    @Override
    protected String ordersTable() { return "kirana_orders"; }
}
