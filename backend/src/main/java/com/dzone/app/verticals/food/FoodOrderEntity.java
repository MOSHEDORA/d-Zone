package com.dzone.app.verticals.food;

import com.dzone.app.verticals.shared.BaseVerticalOrderEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "food_orders", indexes = {
        @Index(name = "idx_fod_ord_buyer", columnList = "buyerId"),
        @Index(name = "idx_fod_ord_seller", columnList = "sellerId")
})
public class FoodOrderEntity extends BaseVerticalOrderEntity {
}
