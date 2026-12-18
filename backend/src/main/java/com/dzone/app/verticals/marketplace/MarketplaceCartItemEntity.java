package com.dzone.app.verticals.marketplace;

import com.dzone.app.verticals.shared.BaseVerticalCartEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "marketplace_cart_items", indexes = {
        @Index(name = "idx_mkt_cart_user", columnList = "userId")
})
public class MarketplaceCartItemEntity extends BaseVerticalCartEntity {
}
