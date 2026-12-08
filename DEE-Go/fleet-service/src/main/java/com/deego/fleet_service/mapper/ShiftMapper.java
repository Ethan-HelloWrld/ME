package com.deego.fleet_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.fleet_service.domain.Shift;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ShiftMapper extends BaseMapper<Shift> {
}