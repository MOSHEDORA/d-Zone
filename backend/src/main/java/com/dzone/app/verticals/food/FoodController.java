package com.dzone.app.verticals.food;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.verticals.shared.AbstractVerticalAppController;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/food")
public class FoodController extends AbstractVerticalAppController {

    public FoodController(VerticalAppSupportService support, AuthHelper authHelper) {
        super(support, authHelper);
    }

    @Override
    protected String verticalKey() { return "food"; }

    @Override
    protected String appName() { return "Food & Dining Mini-App"; }

    @Override
    protected String itemsTable() { return "food_items"; }

    @Override
    protected String cartTable() { return "food_cart_items"; }

    @Override
    protected String ordersTable() { return "food_orders"; }
}
