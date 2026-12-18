package com.dzone.app.verticals.pharmacy;

import com.dzone.app.verticals.shared.BaseVerticalOrderEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "medicine_orders", indexes = {
        @Index(name = "idx_med_ord_buyer", columnList = "buyerId"),
        @Index(name = "idx_med_ord_seller", columnList = "sellerId")
})
public class MedicineOrderEntity extends BaseVerticalOrderEntity {
}
