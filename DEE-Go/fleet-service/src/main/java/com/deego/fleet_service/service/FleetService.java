package com.deego.fleet_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.fleet_service.domain.Courier;
import com.deego.fleet_service.domain.DelayIncident;
import com.deego.fleet_service.domain.LocationPoint;
import com.deego.fleet_service.domain.Shift;
import com.deego.fleet_service.domain.Vehicle;
import com.deego.fleet_service.dto.CourierResponse;
import com.deego.fleet_service.dto.CreateCourierRequest;
import com.deego.fleet_service.dto.CreateVehicleRequest;
import com.deego.fleet_service.dto.DelayResponse;
import com.deego.fleet_service.dto.DelaySummaryResponse;
import com.deego.fleet_service.dto.VanLoadResponse;
import com.deego.fleet_service.dto.LocationRequest;
import com.deego.fleet_service.dto.LocationResponse;
import com.deego.fleet_service.dto.ReportDelayRequest;
import com.deego.fleet_service.dto.ShiftResponse;
import com.deego.fleet_service.dto.StartShiftRequest;
import com.deego.fleet_service.dto.VehicleResponse;
import com.deego.fleet_service.mapper.CourierMapper;
import com.deego.fleet_service.mapper.DelayIncidentMapper;
import com.deego.fleet_service.mapper.LocationPointMapper;
import com.deego.fleet_service.mapper.ShiftMapper;
import com.deego.fleet_service.mapper.VehicleMapper;
import com.deego.fleet_service.security.BranchScope;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FleetService {

    private static final Logger log = LoggerFactory.getLogger(FleetService.class);
    private static final Set<String> REASONS = Set.of("BREAKDOWN", "TRAFFIC", "OTHER");

    private final CourierMapper courierMapper;
    private final VehicleMapper vehicleMapper;
    private final ShiftMapper shiftMapper;
    private final DelayIncidentMapper delayIncidentMapper;
    private final LocationPointMapper locationPointMapper;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String aiAgentUrl;
    private final String routingUrl;

    public FleetService(CourierMapper courierMapper,
            VehicleMapper vehicleMapper,
            ShiftMapper shiftMapper,
            DelayIncidentMapper delayIncidentMapper,
            LocationPointMapper locationPointMapper,
            StringRedisTemplate redis,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${ai-agent.service-url:http://localhost:8088}") String aiAgentUrl,
            @Value("${routing.service-url:http://localhost:8086}") String routingUrl) {
        this.courierMapper = courierMapper;
        this.vehicleMapper = vehicleMapper;
        this.shiftMapper = shiftMapper;
        this.delayIncidentMapper = delayIncidentMapper;
        this.locationPointMapper = locationPointMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.aiAgentUrl = aiAgentUrl;
        this.routingUrl = routingUrl;
    }

    @Transactional
    public CourierResponse openCourier(CreateCourierRequest request, Long callerOrg, Long callerBranch, String teamRole) {
        Long branchId = BranchScope.writeBranch(teamRole, callerBranch, request.getBranchId());
        Long organizationId = callerOrg != null ? callerOrg : request.getOrganizationId();
        Courier existing = courierMapper.selectOne(
                new LambdaQueryWrapper<Courier>().eq(Courier::getUserId, request.getUserId()));
        if (existing != null) {
            if (existing.getBranchId() == null && branchId != null) {
                existing.setBranchId(branchId);
                existing.setOrganizationId(organizationId);
                courierMapper.updateById(existing);
            }
            return toCourier(existing);
        }
        Courier courier = new Courier();
        courier.setUserId(request.getUserId());
        courier.setOrganizationId(organizationId);
        courier.setBranchId(branchId);
        courier.setEmployeeNo(request.getEmployeeNo());
        courier.setPhone(request.getPhone());
        courier.setActive(true);
        courierMapper.insert(courier);
        return toCourier(courier);
    }

    @Transactional
    public CourierResponse relocateCourier(Long userId, Long organizationId, Long branchId, String teamRole) {
        if (teamRole != null && !teamRole.isBlank()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        Courier existing = courierMapper.selectOne(
                new LambdaQueryWrapper<Courier>().eq(Courier::getUserId, userId));
        if (existing == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        existing.setBranchId(branchId);
        if (organizationId != null) {
            existing.setOrganizationId(organizationId);
        }
        courierMapper.updateById(existing);
        return toCourier(existing);
    }

    public List<CourierResponse> list(Long requestedBranch, String teamRole, Long callerBranch, Long callerOrg) {
        Long branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        LambdaQueryWrapper<Courier> query = new LambdaQueryWrapper<Courier>()
                .eq(Courier::getBranchId, branchId)
                .orderByAsc(Courier::getId);
        if (callerOrg != null && teamRole != null && !teamRole.isBlank()) {
            query.eq(Courier::getOrganizationId, callerOrg);
        }
        List<CourierResponse> responses = new ArrayList<>();
        for (Courier courier : courierMapper.selectList(query)) {
            responses.add(toCourier(courier));
        }
        return responses;
    }

    @Transactional
    public VehicleResponse openVehicle(CreateVehicleRequest request) {
        String plate = request.getPlateNo().trim();
        Vehicle existing = vehicleMapper.selectOne(
                new LambdaQueryWrapper<Vehicle>().eq(Vehicle::getPlateNo, plate));
        if (existing != null) {
            return toVehicle(existing);
        }
        Vehicle vehicle = new Vehicle();
        vehicle.setPlateNo(plate);
        vehicle.setCapacity(request.getCapacity() != null ? request.getCapacity() : 20);
        vehicle.setStatus("AVAILABLE");
        vehicleMapper.insert(vehicle);
        return toVehicle(vehicle);
    }

    @Transactional
    public ShiftResponse startShift(StartShiftRequest request) {
        Courier courier = courierMapper.selectById(request.getCourierId());
        if (courier == null || !Boolean.TRUE.equals(courier.getActive())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        Vehicle vehicle = vehicleMapper.selectById(request.getVehicleId());
        if (vehicle == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown vehicle");
        }
        Shift active = activeShift(courier.getId());
        if (active != null) {
            if (active.getVehicleId().equals(vehicle.getId())) {
                return toShift(active);
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Courier is already on a shift");
        }
        if (!"AVAILABLE".equals(vehicle.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vehicle is not available");
        }
        Shift shift = new Shift();
        shift.setCourierId(courier.getId());
        shift.setVehicleId(vehicle.getId());
        shift.setStartedAt(LocalDateTime.now());
        shift.setStatus("ACTIVE");
        shiftMapper.insert(shift);
        vehicle.setStatus("IN_USE");
        vehicleMapper.updateById(vehicle);
        return toShift(shift);
    }

    public LocationResponse saveLocation(Long courierId, LocationRequest request) {
        if (courierMapper.selectById(courierId) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        Shift shift = activeShift(courierId);
        if (shift == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Courier is not on a shift");
        }
        LocalDateTime recordedAt = LocalDateTime.now();
        LocationPoint point = new LocationPoint();
        point.setCourierId(courierId);
        point.setShiftId(shift.getId());
        point.setLng(request.getLng());
        point.setLat(request.getLat());
        point.setRecordedAt(recordedAt);
        locationPointMapper.insert(point);
        String json = "{\"lng\":" + request.getLng().toPlainString()
                + ",\"lat\":" + request.getLat().toPlainString()
                + ",\"recordedAt\":\"" + recordedAt + "\"}";
        redis.opsForValue().set(locationKey(courierId), json);
        LocationResponse response = new LocationResponse();
        response.setCourierId(courierId);
        response.setLng(request.getLng());
        response.setLat(request.getLat());
        response.setRecordedAt(recordedAt);
        return response;
    }

    public LocationResponse location(Long courierId) {
        if (courierMapper.selectById(courierId) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        String raw = redis.opsForValue().get(locationKey(courierId));
        if (raw == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No live position");
        }
        try {
            JsonNode node = objectMapper.readTree(raw);
            LocationResponse response = new LocationResponse();
            response.setCourierId(courierId);
            response.setLng(node.get("lng").decimalValue());
            response.setLat(node.get("lat").decimalValue());
            response.setRecordedAt(LocalDateTime.parse(node.get("recordedAt").asText()));
            return response;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored position is unreadable");
        }
    }

    @Transactional
    public DelayResponse reportDelay(ReportDelayRequest request, Long callerOrg, Long callerBranch, String teamRole) {
        String reason = request.getReason().trim().toUpperCase();
        if (!REASONS.contains(reason)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reason must be BREAKDOWN, TRAFFIC, or OTHER");
        }
        String detail = request.getDetail() == null ? null : request.getDetail().trim();
        if (detail != null && detail.length() > 512) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Detail is too long");
        }
        if (detail != null && detail.isEmpty()) {
            detail = null;
        }
        Courier courier = courierMapper.selectById(request.getCourierId());
        if (courier == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        Shift shift = activeShift(courier.getId());
        if (shift == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Courier is not on a shift");
        }
        DelayIncident open = openIncident(shift.getId());
        if (open != null) {
            assertCanReadDelay(teamRole, callerBranch, callerOrg, open);
            return toDelay(open);
        }
        Long branchId = BranchScope.writeBranch(teamRole, callerBranch, request.getBranchId(), true);
        Long organizationId = callerOrg != null ? callerOrg : request.getOrganizationId();
        if (branchId == null) {
            branchId = courier.getBranchId();
        }
        if (organizationId == null) {
            organizationId = courier.getOrganizationId();
        }
        if (teamRole != null && !teamRole.isBlank()) {
            if (courier.getOrganizationId() != null && callerOrg != null
                    && !courier.getOrganizationId().equals(callerOrg)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
            if (courier.getBranchId() != null && branchId != null && !courier.getBranchId().equals(branchId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
        }
        DelayIncident incident = new DelayIncident();
        incident.setShiftId(shift.getId());
        incident.setVehicleId(shift.getVehicleId());
        incident.setOrganizationId(organizationId);
        incident.setBranchId(branchId);
        incident.setReason(reason);
        incident.setDetail(detail);
        incident.setStartedAt(LocalDateTime.now());
        delayIncidentMapper.insert(incident);
        if ("BREAKDOWN".equals(reason)) {
            Vehicle vehicle = vehicleMapper.selectById(shift.getVehicleId());
            vehicle.setStatus("BROKEN");
            vehicleMapper.updateById(vehicle);
        }
        return toDelay(incident);
    }

    public DelayResponse delay(Long id, String teamRole, Long callerBranch, Long callerOrg) {
        DelayIncident incident = delayIncidentMapper.selectById(id);
        if (incident == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown delay");
        }
        assertCanReadDelay(teamRole, callerBranch, callerOrg, incident);
        return toDelay(incident);
    }

    public List<DelayResponse> delays(Long vehicleId, Long requestedBranch, String teamRole, Long callerBranch,
            Long callerOrg) {
        if (vehicleId != null) {
            if (vehicleMapper.selectById(vehicleId) == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown vehicle");
            }
            List<DelayResponse> responses = new ArrayList<>();
            for (DelayIncident incident : delayIncidentMapper.selectList(
                    new LambdaQueryWrapper<DelayIncident>()
                            .eq(DelayIncident::getVehicleId, vehicleId)
                            .orderByDesc(DelayIncident::getId))) {
                if (canReadDelay(teamRole, callerBranch, callerOrg, incident)) {
                    responses.add(toDelay(incident));
                }
            }
            return responses;
        }
        Long branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        LambdaQueryWrapper<DelayIncident> query = new LambdaQueryWrapper<DelayIncident>()
                .eq(DelayIncident::getBranchId, branchId)
                .orderByDesc(DelayIncident::getId);
        if (callerOrg != null && teamRole != null && !teamRole.isBlank()) {
            query.eq(DelayIncident::getOrganizationId, callerOrg);
        }
        List<DelayResponse> responses = new ArrayList<>();
        for (DelayIncident incident : delayIncidentMapper.selectList(query)) {
            responses.add(toDelay(incident));
        }
        return responses;
    }

    @Transactional
    public DelayResponse clearDelay(Long id, String teamRole, Long callerBranch, Long callerOrg) {
        DelayIncident incident = delayIncidentMapper.selectById(id);
        if (incident == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown delay");
        }
        assertCanReadDelay(teamRole, callerBranch, callerOrg, incident);
        BranchScope.checkWrite(teamRole, callerBranch, incident.getBranchId());
        if (incident.getClearedAt() != null) {
            return toDelay(incident);
        }
        LocalDateTime clearedAt = LocalDateTime.now();
        incident.setClearedAt(clearedAt);
        incident.setDurationMinutes(minutesBetween(incident.getStartedAt(), clearedAt));
        delayIncidentMapper.updateById(incident);
        Vehicle vehicle = vehicleMapper.selectById(incident.getVehicleId());
        if (vehicle != null && "BROKEN".equals(vehicle.getStatus())) {
            Shift shift = shiftMapper.selectById(incident.getShiftId());
            boolean stillOut = shift != null && "ACTIVE".equals(shift.getStatus());
            vehicle.setStatus(stillOut ? "IN_USE" : "AVAILABLE");
            vehicleMapper.updateById(vehicle);
        }
        return toDelay(incident);
    }

    public void finishIncident(Long incidentId) {
        try {
            http.post()
                    .uri(aiAgentUrl + "/plans/incidents/" + incidentId + "/finish")
                    .retrieve()
                    .toBodilessEntity();
        } catch (RuntimeException ex) {
            log.warn("Delay plan was not closed for incident {}: {}", incidentId, ex.toString());
        }
    }

    private void assertCanReadDelay(String teamRole, Long callerBranch, Long callerOrg, DelayIncident incident) {
        if (!canReadDelay(teamRole, callerBranch, callerOrg, incident)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
    }

    private boolean canReadDelay(String teamRole, Long callerBranch, Long callerOrg, DelayIncident incident) {
        if (teamRole == null || teamRole.isBlank()) {
            return true;
        }
        if (callerOrg != null && incident.getOrganizationId() != null
                && !callerOrg.equals(incident.getOrganizationId())) {
            return false;
        }
        if (incident.getBranchId() == null || "OWNER".equals(teamRole.trim().toUpperCase())) {
            return true;
        }
        return incident.getBranchId().equals(callerBranch);
    }

    private DelayIncident openIncident(Long shiftId) {
        List<DelayIncident> rows = delayIncidentMapper.selectList(
                new LambdaQueryWrapper<DelayIncident>()
                        .eq(DelayIncident::getShiftId, shiftId)
                        .isNull(DelayIncident::getClearedAt)
                        .orderByDesc(DelayIncident::getId)
                        .last("LIMIT 1"));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private DelayResponse toDelay(DelayIncident incident) {
        Vehicle vehicle = vehicleMapper.selectById(incident.getVehicleId());
        Shift shift = shiftMapper.selectById(incident.getShiftId());
        DelayResponse response = new DelayResponse();
        response.setId(incident.getId());
        response.setShiftId(incident.getShiftId());
        response.setCourierId(shift == null ? null : shift.getCourierId());
        response.setVehicleId(incident.getVehicleId());
        response.setOrganizationId(incident.getOrganizationId());
        response.setBranchId(incident.getBranchId());
        response.setReason(incident.getReason());
        response.setDetail(incident.getDetail());
        response.setStartedAt(incident.getStartedAt());
        response.setClearedAt(incident.getClearedAt());
        response.setDurationMinutes(incident.getDurationMinutes());
        response.setVehicleStatus(vehicle == null ? null : vehicle.getStatus());
        return response;
    }

    private Shift activeShift(Long courierId) {
        List<Shift> shifts = shiftMapper.selectList(
                new LambdaQueryWrapper<Shift>()
                        .eq(Shift::getCourierId, courierId)
                        .eq(Shift::getStatus, "ACTIVE")
                        .orderByDesc(Shift::getId)
                        .last("LIMIT 1"));
        return shifts.isEmpty() ? null : shifts.get(0);
    }

    public List<LocationResponse> trail(Long courierId) {
        if (courierMapper.selectById(courierId) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        Shift shift = activeShift(courierId);
        if (shift == null) {
            List<Shift> shifts = shiftMapper.selectList(
                    new LambdaQueryWrapper<Shift>()
                            .eq(Shift::getCourierId, courierId)
                            .orderByDesc(Shift::getId)
                            .last("LIMIT 1"));
            shift = shifts.isEmpty() ? null : shifts.get(0);
        }
        if (shift == null) {
            return List.of();
        }
        List<LocationPoint> points = locationPointMapper.selectList(
                new LambdaQueryWrapper<LocationPoint>()
                        .eq(LocationPoint::getShiftId, shift.getId())
                        .orderByAsc(LocationPoint::getRecordedAt)
                        .orderByAsc(LocationPoint::getId));
        List<LocationResponse> responses = new ArrayList<>();
        for (LocationPoint point : points) {
            LocationResponse response = new LocationResponse();
            response.setCourierId(courierId);
            response.setLng(point.getLng());
            response.setLat(point.getLat());
            response.setRecordedAt(point.getRecordedAt());
            responses.add(response);
        }
        return responses;
    }

    public VanLoadResponse vanLoad(Long courierId) {
        Courier courier = courierMapper.selectById(courierId);
        if (courier == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown courier");
        }
        LocalDate today = LocalDate.now();
        VanLoadResponse response = new VanLoadResponse();
        response.setCourierId(courierId);
        response.setServiceDate(today);
        Shift shift = activeShift(courierId);
        if (shift != null) {
            response.setVehicleId(shift.getVehicleId());
            Vehicle vehicle = vehicleMapper.selectById(shift.getVehicleId());
            if (vehicle != null) {
                response.setCapacity(vehicle.getCapacity());
            }
        }
        try {
            Map<String, Object> body = http.get()
                    .uri(routingUrl + "/routes/load?courierId=" + courierId + "&serviceDate=" + today)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            if (body != null) {
                response.setStopCount(number(body.get("stopCount")));
                response.setPendingStops(number(body.get("pendingStops")));
                response.setDoneStops(number(body.get("doneStops")));
                response.setSkippedStops(number(body.get("skippedStops")));
                if (body.get("weightKg") instanceof Number weight) {
                    response.setWeightKg(BigDecimal.valueOf(weight.doubleValue()));
                }
            }
        } catch (RuntimeException ex) {
            log.warn("Could not read the route load for courier {}: {}", courierId, ex.toString());
        }
        return response;
    }

    public DelaySummaryResponse delaySummary(LocalDate day, Long requestedBranch, String teamRole,
            Long callerBranch, Long callerOrg) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        Long branchId = null;
        boolean scoped = teamRole != null && !teamRole.isBlank();
        if (scoped) {
            branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        }
        DelaySummaryResponse summary = new DelaySummaryResponse();
        summary.setDay(day);
        Map<String, DelaySummaryResponse.ReasonCount> reasons = new LinkedHashMap<>();
        LocalDateTime now = LocalDateTime.now();
        for (DelayIncident incident : delayIncidentMapper.selectList(new LambdaQueryWrapper<>())) {
            if (incident.getStartedAt() == null || !incident.getStartedAt().toLocalDate().equals(day)) {
                continue;
            }
            if (scoped && (branchId == null || !branchId.equals(incident.getBranchId()))) {
                continue;
            }
            if (scoped && callerOrg != null && incident.getOrganizationId() != null
                    && !callerOrg.equals(incident.getOrganizationId())) {
                continue;
            }
            int minutes = incident.getDurationMinutes() != null
                    ? incident.getDurationMinutes()
                    : minutesBetween(incident.getStartedAt(), now);
            summary.setIncidents(summary.getIncidents() + 1);
            summary.setMinutes(summary.getMinutes() + minutes);
            DelaySummaryResponse.ReasonCount reason = reasons.computeIfAbsent(incident.getReason(), key -> {
                DelaySummaryResponse.ReasonCount row = new DelaySummaryResponse.ReasonCount();
                row.setReason(key);
                return row;
            });
            reason.setCount(reason.getCount() + 1);
            reason.setMinutes(reason.getMinutes() + minutes);
        }
        summary.setReasons(new ArrayList<>(reasons.values()));
        Set<Long> couriers = new LinkedHashSet<>();
        for (Shift shift : shiftMapper.selectList(new LambdaQueryWrapper<>())) {
            if (shift.getStartedAt() == null || !shift.getStartedAt().toLocalDate().equals(day)) {
                continue;
            }
            if (scoped) {
                Courier courier = courierMapper.selectById(shift.getCourierId());
                if (courier == null || branchId == null || !branchId.equals(courier.getBranchId())) {
                    continue;
                }
                if (callerOrg != null && courier.getOrganizationId() != null
                        && !callerOrg.equals(courier.getOrganizationId())) {
                    continue;
                }
            }
            couriers.add(shift.getCourierId());
        }
        summary.setActiveCouriers(couriers.size());
        return summary;
    }

    private int minutesBetween(LocalDateTime start, LocalDateTime end) {
        if (start == null || end == null || end.isBefore(start)) {
            return 0;
        }
        long minutes = Duration.between(start, end).toMinutes();
        return minutes > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) minutes;
    }

    private int number(Object value) {
        return value instanceof Number counted ? counted.intValue() : 0;
    }

    private String locationKey(Long courierId) {
        return "fleet:courier:" + courierId + ":location";
    }

    private CourierResponse toCourier(Courier courier) {
        CourierResponse response = new CourierResponse();
        response.setId(courier.getId());
        response.setUserId(courier.getUserId());
        response.setOrganizationId(courier.getOrganizationId());
        response.setBranchId(courier.getBranchId());
        response.setEmployeeNo(courier.getEmployeeNo());
        response.setPhone(courier.getPhone());
        response.setActive(courier.getActive());
        return response;
    }

    private VehicleResponse toVehicle(Vehicle vehicle) {
        VehicleResponse response = new VehicleResponse();
        response.setId(vehicle.getId());
        response.setPlateNo(vehicle.getPlateNo());
        response.setCapacity(vehicle.getCapacity());
        response.setStatus(vehicle.getStatus());
        return response;
    }

    private ShiftResponse toShift(Shift shift) {
        ShiftResponse response = new ShiftResponse();
        response.setId(shift.getId());
        response.setCourierId(shift.getCourierId());
        response.setVehicleId(shift.getVehicleId());
        response.setStatus(shift.getStatus());
        response.setStartedAt(shift.getStartedAt());
        return response;
    }
}