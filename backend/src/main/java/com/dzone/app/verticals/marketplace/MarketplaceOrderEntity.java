package com.dzone.app.verticals.marketplace;

import com.dzone.app.verticals.shared.BaseVerticalOrderEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "marketplace_orders", indexes = {
        @Index(name = "idx_mkt_ord_buyer", columnList = "buyerId"),
        @Index(name = "idx_mkt_ord_seller", columnList = "sellerId")
})
public class MarketplaceOrderEntity extends BaseVerticalOrderEntity {
}
