package com.deego.fleet_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.fleet_service.domain.Courier;
import com.deego.fleet_service.domain.Shift;
import com.deego.fleet_service.domain.Vehicle;
import com.deego.fleet_service.dto.CourierResponse;
import com.deego.fleet_service.dto.CreateCourierRequest;
import com.deego.fleet_service.dto.CreateVehicleRequest;
import com.deego.fleet_service.dto.LocationRequest;
import com.deego.fleet_service.dto.LocationResponse;
import com.deego.fleet_service.dto.ShiftResponse;
import com.deego.fleet_service.dto.StartShiftRequest;
import com.deego.fleet_service.dto.VehicleResponse;
import com.deego.fleet_service.mapper.CourierMapper;
import com.deego.fleet_service.mapper.ShiftMapper;
import com.deego.fleet_service.mapper.VehicleMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FleetService {

    private final CourierMapper courierMapper;
    private final VehicleMapper vehicleMapper;
    private final ShiftMapper shiftMapper;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    public FleetService(CourierMapper courierMapper,
            VehicleMapper vehicleMapper,
            ShiftMapper shiftMapper,
            StringRedisTemplate redis,
            ObjectMapper objectMapper) {
        this.courierMapper = courierMapper;
        this.vehicleMapper = vehicleMapper;
        this.shiftMapper = shiftMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public CourierResponse openCourier(CreateCourierRequest request) {
        Courier existing = courierMapper.selectOne(
                new LambdaQueryWrapper<Courier>().eq(Courier::getUserId, request.getUserId()));
        if (existing != null) {
            return toCourier(existing);
        }
        Courier courier = new Courier();
        courier.setUserId(request.getUserId());
        courier.setEmployeeNo(request.getEmployeeNo());
        courier.setPhone(request.getPhone());
        courier.setActive(true);
        courierMapper.insert(courier);
        return toCourier(courier);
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