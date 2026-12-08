package com.deego.fleet_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.fleet_service.domain.Courier;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CourierMapper extends BaseMapper<Courier> {
}