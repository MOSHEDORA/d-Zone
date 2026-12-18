package com.dzone.app.verticals.kirana;

import com.dzone.app.verticals.shared.BaseVerticalCartEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "kirana_cart_items", indexes = {
        @Index(name = "idx_krn_cart_user", columnList = "userId")
})
public class KiranaCartItemEntity extends BaseVerticalCartEntity {
}
