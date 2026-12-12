package com.deego.shipment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class CreateShipmentRequest {

    @NotNull
    private Long organizationId;

    private Long branchId;
    private Long customerUserId;
    private String externalOrderNo;

    @NotBlank
    private String senderName;
    private String senderPhone;
    @NotBlank
    private String senderAddress;

    @NotBlank
    private String recipientName;
    @NotBlank
    private String recipientPhone;
    @NotBlank
    private String recipientAddress;

    private BigDecimal recipientLat;
    private BigDecimal recipientLng;
    private Long warehouseId;
    private BigDecimal weightKg;
    private String notes;
    private LocalDateTime promisedStart;
    private LocalDateTime promisedEnd;
    private String pickup;
    private String holdReason;

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getBranchId() {
        return branchId;
    }

    public void setBranchId(Long branchId) {
        this.branchId = branchId;
    }

    public Long getCustomerUserId() {
        return customerUserId;
    }

    public void setCustomerUserId(Long customerUserId) {
        this.customerUserId = customerUserId;
    }

    public String getExternalOrderNo() {
        return externalOrderNo;
    }

    public void setExternalOrderNo(String externalOrderNo) {
        this.externalOrderNo = externalOrderNo;
    }

    public String getSenderName() {
        return senderName;
    }

    public void setSenderName(String senderName) {
        this.senderName = senderName;
    }

    public String getSenderPhone() {
        return senderPhone;
    }

    public void setSenderPhone(String senderPhone) {
        this.senderPhone = senderPhone;
    }

    public String getSenderAddress() {
        return senderAddress;
    }

    public void setSenderAddress(String senderAddress) {
        this.senderAddress = senderAddress;
    }

    public String getRecipientName() {
        return recipientName;
    }

    public void setRecipientName(String recipientName) {
        this.recipientName = recipientName;
    }

    public String getRecipientPhone() {
        return recipientPhone;
    }

    public void setRecipientPhone(String recipientPhone) {
        this.recipientPhone = recipientPhone;
    }

    public String getRecipientAddress() {
        return recipientAddress;
    }

    public void setRecipientAddress(String recipientAddress) {
        this.recipientAddress = recipientAddress;
    }

    public BigDecimal getRecipientLat() {
        return recipientLat;
    }

    public void setRecipientLat(BigDecimal recipientLat) {
        this.recipientLat = recipientLat;
    }

    public BigDecimal getRecipientLng() {
        return recipientLng;
    }

    public void setRecipientLng(BigDecimal recipientLng) {
        this.recipientLng = recipientLng;
    }

    public Long getWarehouseId() {
        return warehouseId;
    }

    public void setWarehouseId(Long warehouseId) {
        this.warehouseId = warehouseId;
    }

    public BigDecimal getWeightKg() {
        return weightKg;
    }

    public void setWeightKg(BigDecimal weightKg) {
        this.weightKg = weightKg;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public LocalDateTime getPromisedStart() {
        return promisedStart;
    }

    public void setPromisedStart(LocalDateTime promisedStart) {
        this.promisedStart = promisedStart;
    }

    public LocalDateTime getPromisedEnd() {
        return promisedEnd;
    }

    public void setPromisedEnd(LocalDateTime promisedEnd) {
        this.promisedEnd = promisedEnd;
    }

    public String getPickup() {
        return pickup;
    }

    public void setPickup(String pickup) {
        this.pickup = pickup;
    }

    public String getHoldReason() {
        return holdReason;
    }

    public void setHoldReason(String holdReason) {
        this.holdReason = holdReason;
    }
}