package com.deego.fleet_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.fleet_service.domain.Courier;
import com.deego.fleet_service.domain.DelayIncident;
import com.deego.fleet_service.domain.Shift;
import com.deego.fleet_service.domain.Vehicle;
import com.deego.fleet_service.dto.CourierResponse;
import com.deego.fleet_service.dto.CreateCourierRequest;
import com.deego.fleet_service.dto.CreateVehicleRequest;
import com.deego.fleet_service.dto.DelayResponse;
import com.deego.fleet_service.dto.LocationRequest;
import com.deego.fleet_service.dto.LocationResponse;
import com.deego.fleet_service.dto.ReportDelayRequest;
import com.deego.fleet_service.dto.ShiftResponse;
import com.deego.fleet_service.dto.StartShiftRequest;
import com.deego.fleet_service.dto.VehicleResponse;
import com.deego.fleet_service.mapper.CourierMapper;
import com.deego.fleet_service.mapper.DelayIncidentMapper;
import com.deego.fleet_service.mapper.ShiftMapper;
import com.deego.fleet_service.mapper.VehicleMapper;
import com.deego.fleet_service.security.BranchScope;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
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
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String aiAgentUrl;

    public FleetService(CourierMapper courierMapper,
            VehicleMapper vehicleMapper,
            ShiftMapper shiftMapper,
            DelayIncidentMapper delayIncidentMapper,
            StringRedisTemplate redis,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${ai-agent.service-url:http://localhost:8088}") String aiAgentUrl) {
        this.courierMapper = courierMapper;
        this.vehicleMapper = vehicleMapper;
        this.shiftMapper = shiftMapper;
        this.delayIncidentMapper = delayIncidentMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.aiAgentUrl = aiAgentUrl;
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
        if (activeShift(courierId) == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Courier is not on a shift");
        }
        LocalDateTime recordedAt = LocalDateTime.now();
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
        incident.setClearedAt(LocalDateTime.now());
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