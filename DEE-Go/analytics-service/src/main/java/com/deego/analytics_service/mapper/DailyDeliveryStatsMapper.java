package com.deego.analytics_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.analytics_service.domain.DailyDeliveryStats;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DailyDeliveryStatsMapper extends BaseMapper<DailyDeliveryStats> {
}