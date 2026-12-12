package com.deego.shipment.label;

import com.deego.shipment.dto.ShipmentResponse;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Font;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfWriter;
import java.io.ByteArrayOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class LabelPdf {

    private LabelPdf() {
    }

    public static byte[] render(ShipmentResponse shipment) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A6);
        try {
            PdfWriter writer = PdfWriter.getInstance(document, out);
            writer.setCompressionLevel(0);
            document.open();
            Font title = new Font(Font.HELVETICA, 14, Font.BOLD);
            Font body = new Font(Font.HELVETICA, 10, Font.NORMAL);
            document.add(new Paragraph(text(shipment.getTrackingNo()), title));
            document.add(new Paragraph("From", body));
            document.add(new Paragraph(text(shipment.getSenderName()), body));
            document.add(new Paragraph(text(shipment.getSenderAddress()), body));
            document.add(new Paragraph("To", body));
            document.add(new Paragraph(text(shipment.getRecipientName()), body));
            document.add(new Paragraph(text(shipment.getRecipientPhone()), body));
            document.add(new Paragraph(text(shipment.getRecipientAddress()), body));
            document.add(new Paragraph("Weight: " + weight(shipment), body));
            document.close();
        } catch (DocumentException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Label could not be written");
        }
        return out.toByteArray();
    }

    private static String text(String value) {
        return value == null ? "" : value;
    }

    private static String weight(ShipmentResponse shipment) {
        if (shipment.getWeightKg() == null) {
            return "";
        }
        return shipment.getWeightKg().stripTrailingZeros().toPlainString() + " kg";
    }
}
