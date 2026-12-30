package com.dzone.app.volunteer;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "volunteer_profiles", indexes = {
        @Index(name = "idx_vol_city", columnList = "city"),
        @Index(name = "idx_vol_blood", columnList = "bloodGroup"),
        @Index(name = "idx_vol_avail", columnList = "availabilityStatus")
})
public class VolunteerProfileEntity {
    @Id
    @Column(length = 128)
    private String userId;

    @Column(nullable = false, length = 100)
    private String fullName;

    @Column(nullable = false, length = 32)
    private String phone = "";

    @Column(nullable = false, length = 80)
    private String city = "";

    @Column(nullable = false, length = 100)
    private String area = "";

    @Column(nullable = false, length = 16)
    private String pincode = "";

    @Column(nullable = false, length = 12)
    private String bloodGroup = "Unknown";

    @Column(nullable = false)
    private boolean willingBloodDonate = false;

    @Column(length = 24)
    private String lastBloodDonationDate = "";

    private Integer age;
    private Integer weightKg;

    @Column(nullable = false)
    private boolean willingFoodDonate = false;

    @Column(nullable = false)
    private boolean willingFoodDistribute = false;

    @Column(nullable = false)
    private boolean willingClothesDonate = false;

    @Column(nullable = false)
    private boolean willingMedicineHelp = false;

    @Column(nullable = false)
    private boolean willingTransportHelp = false;

    @Column(nullable = false)
    private boolean willingShelterHelp = false;

    @Column(nullable = false)
    private boolean hasVehicle = false;

    @Column(nullable = false, length = 32)
    private String vehicleType = "None";

    @Column(nullable = false, length = 24)
    private String availabilityStatus = "available";

    @Column(nullable = false, length = 32)
    private String preferredTimeSlot = "Anytime";

    @Column(nullable = false)
    private boolean notifyBlood = true;

    @Column(nullable = false)
    private boolean notifyFood = true;

    @Column(nullable = false)
    private boolean notifyDrives = true;

    @Column(nullable = false, length = 500)
    private String bio = "";

    @Column(nullable = false)
    private int completedHelpsCount = 0;

    @Column(nullable = false)
    private int mealsDistributedCount = 0;

    @Column(nullable = false)
    private int bloodDonationsCount = 0;

    @Column(nullable = false)
    private boolean isActive = true;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public String getBloodGroup() { return bloodGroup; }
    public void setBloodGroup(String bloodGroup) { this.bloodGroup = bloodGroup; }
    public boolean isWillingBloodDonate() { return willingBloodDonate; }
    public void setWillingBloodDonate(boolean willingBloodDonate) { this.willingBloodDonate = willingBloodDonate; }
    public String getLastBloodDonationDate() { return lastBloodDonationDate; }
    public void setLastBloodDonationDate(String lastBloodDonationDate) { this.lastBloodDonationDate = lastBloodDonationDate; }
    public Integer getAge() { return age; }
    public void setAge(Integer age) { this.age = age; }
    public Integer getWeightKg() { return weightKg; }
    public void setWeightKg(Integer weightKg) { this.weightKg = weightKg; }
    public boolean isWillingFoodDonate() { return willingFoodDonate; }
    public void setWillingFoodDonate(boolean willingFoodDonate) { this.willingFoodDonate = willingFoodDonate; }
    public boolean isWillingFoodDistribute() { return willingFoodDistribute; }
    public void setWillingFoodDistribute(boolean willingFoodDistribute) { this.willingFoodDistribute = willingFoodDistribute; }
    public boolean isWillingClothesDonate() { return willingClothesDonate; }
    public void setWillingClothesDonate(boolean willingClothesDonate) { this.willingClothesDonate = willingClothesDonate; }
    public boolean isWillingMedicineHelp() { return willingMedicineHelp; }
    public void setWillingMedicineHelp(boolean willingMedicineHelp) { this.willingMedicineHelp = willingMedicineHelp; }
    public boolean isWillingTransportHelp() { return willingTransportHelp; }
    public void setWillingTransportHelp(boolean willingTransportHelp) { this.willingTransportHelp = willingTransportHelp; }
    public boolean isWillingShelterHelp() { return willingShelterHelp; }
    public void setWillingShelterHelp(boolean willingShelterHelp) { this.willingShelterHelp = willingShelterHelp; }
    public boolean isHasVehicle() { return hasVehicle; }
    public void setHasVehicle(boolean hasVehicle) { this.hasVehicle = hasVehicle; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public String getAvailabilityStatus() { return availabilityStatus; }
    public void setAvailabilityStatus(String availabilityStatus) { this.availabilityStatus = availabilityStatus; }
    public String getPreferredTimeSlot() { return preferredTimeSlot; }
    public void setPreferredTimeSlot(String preferredTimeSlot) { this.preferredTimeSlot = preferredTimeSlot; }
    public boolean isNotifyBlood() { return notifyBlood; }
    public void setNotifyBlood(boolean notifyBlood) { this.notifyBlood = notifyBlood; }
    public boolean isNotifyFood() { return notifyFood; }
    public void setNotifyFood(boolean notifyFood) { this.notifyFood = notifyFood; }
    public boolean isNotifyDrives() { return notifyDrives; }
    public void setNotifyDrives(boolean notifyDrives) { this.notifyDrives = notifyDrives; }
    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }
    public int getCompletedHelpsCount() { return completedHelpsCount; }
    public void setCompletedHelpsCount(int completedHelpsCount) { this.completedHelpsCount = completedHelpsCount; }
    public int getMealsDistributedCount() { return mealsDistributedCount; }
    public void setMealsDistributedCount(int mealsDistributedCount) { this.mealsDistributedCount = mealsDistributedCount; }
    public int getBloodDonationsCount() { return bloodDonationsCount; }
    public void setBloodDonationsCount(int bloodDonationsCount) { this.bloodDonationsCount = bloodDonationsCount; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
