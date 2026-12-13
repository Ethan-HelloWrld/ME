package com.deego.ai_agent_service.service;

import com.deego.ai_agent_service.dto.PlanResponse;
import com.deego.ai_agent_service.dto.RankedParcel;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashSet;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

/** Checks existing resource ownership instead of trusting identifiers in a plan body. */
@Component
public class PlanScope {
    private final RestClient http;
    private final String fleetUrl;
    private final String shipmentUrl;

    @Autowired
    public PlanScope(RestClient.Builder builder,
            @Value("${fleet.service-url:http://localhost:8085}") String fleetUrl,
            @Value("${shipment.service-url:http://localhost:8082}") String shipmentUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(3000);
        this.http = builder.requestFactory(factory).build();
        this.fleetUrl = fleetUrl;
        this.shipmentUrl = shipmentUrl;
    }

    PlanScope(RestClient http, String fleetUrl, String shipmentUrl) {
        this.http = http;
        this.fleetUrl = fleetUrl;
        this.shipmentUrl = shipmentUrl;
    }

    public void plan(PlanResponse plan, Long org, Long branch, String team, boolean write) {
        LinkedHashSet<String> parcels = new LinkedHashSet<>();
        if (plan.getRankedParcels() != null)
            plan.getRankedParcels().forEach(parcel -> parcels.add(parcel.getTrackingNo()));
        if (plan.getSuggestions() != null)
            for (List<RankedParcel> suggestion : plan.getSuggestions())
                suggestion.forEach(parcel -> parcels.add(parcel.getTrackingNo()));
        check(plan.getIncidentId(), List.copyOf(parcels), org, branch, team, write);
    }

    public void check(Long incident, List<String> parcels, Long org, Long branch, String team, boolean write) {
        // Existing trusted service-to-service callers have no gateway stamp.
        // Service ports must remain private; this is not direct-port authentication.
        if (org == null && branch == null && team == null) return;
        if (org == null || branch == null || team == null)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Organization and branch are required");
        resource(fleetUrl + "/fleet/delays/{id}", incident, org, branch, team, write);
        if (parcels != null) for (String parcel : parcels)
            resource(shipmentUrl + "/shipments/{id}", parcel, org, branch, team, write);
    }

    private void resource(String url, Object id, Long org, Long branch, String team, boolean write) {
        Map<String, Object> row;
        try {
            row = http.get().uri(url, id)
                    .header("X-Deego-Organization-Id", org.toString())
                    .header("X-Deego-Branch-Id", branch.toString())
                    .header("X-Deego-Team-Role", team)
                    .retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { });
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 404) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan resource not found");
            if (status == 403) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Plan resource is outside scope");
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Plan resource unavailable");
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Plan resource unavailable");
        }
        if (row == null || !same(row.get("organizationId"), org)
                || ((write || !"OWNER".equals(team)) && !same(row.get("branchId"), branch)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Plan resource is outside scope");
    }

    private boolean same(Object value, Long expected) {
        return value instanceof Number number && number.longValue() == expected;
    }
}
