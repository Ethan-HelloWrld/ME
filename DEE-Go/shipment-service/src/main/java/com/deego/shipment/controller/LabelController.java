package com.deego.shipment.controller;

import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.label.LabelPdf;
import com.deego.shipment.service.ShipmentService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/labels")
public class LabelController {

    private final ShipmentService shipmentService;

    public LabelController(ShipmentService shipmentService) {
        this.shipmentService = shipmentService;
    }

    @GetMapping(value = "/{trackingNo}.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        if (organizationId == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        ShipmentResponse shipment = shipmentService.getByTrackingNo(trackingNo, teamRole, branchId, organizationId);
        byte[] pdf = LabelPdf.render(shipment);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + shipment.getTrackingNo() + ".pdf\"")
                .body(pdf);
    }
}
