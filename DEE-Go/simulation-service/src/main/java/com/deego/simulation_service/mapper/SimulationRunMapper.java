package com.deego.simulation_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.simulation_service.domain.SimulationRun;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SimulationRunMapper extends BaseMapper<SimulationRun> {
}