package com.dzone.app.verticals.kirana;

import com.dzone.app.verticals.shared.BaseVerticalOrderEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "kirana_orders", indexes = {
        @Index(name = "idx_krn_ord_buyer", columnList = "buyerId"),
        @Index(name = "idx_krn_ord_seller", columnList = "sellerId")
})
public class KiranaOrderEntity extends BaseVerticalOrderEntity {
}
