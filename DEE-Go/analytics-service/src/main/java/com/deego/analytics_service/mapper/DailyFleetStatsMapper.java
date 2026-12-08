package com.deego.analytics_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.analytics_service.domain.DailyFleetStats;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DailyFleetStatsMapper extends BaseMapper<DailyFleetStats> {
}