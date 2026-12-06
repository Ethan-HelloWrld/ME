package com.deego.shipment.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.shipment.domain.Shipment;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ShipmentMapper extends BaseMapper<Shipment> {
}