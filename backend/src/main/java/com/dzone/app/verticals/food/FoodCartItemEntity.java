package com.dzone.app.verticals.food;

import com.dzone.app.verticals.shared.BaseVerticalCartEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "food_cart_items", indexes = {
        @Index(name = "idx_fod_cart_user", columnList = "userId")
})
public class FoodCartItemEntity extends BaseVerticalCartEntity {
}
