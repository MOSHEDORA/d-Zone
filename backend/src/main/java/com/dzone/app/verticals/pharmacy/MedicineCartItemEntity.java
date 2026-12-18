package com.dzone.app.verticals.pharmacy;

import com.dzone.app.verticals.shared.BaseVerticalCartEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "medicine_cart_items", indexes = {
        @Index(name = "idx_med_cart_user", columnList = "userId")
})
public class MedicineCartItemEntity extends BaseVerticalCartEntity {
}
