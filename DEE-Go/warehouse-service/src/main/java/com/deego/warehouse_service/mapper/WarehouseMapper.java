package com.deego.warehouse_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.warehouse_service.domain.Warehouse;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface WarehouseMapper extends BaseMapper<Warehouse> {
}