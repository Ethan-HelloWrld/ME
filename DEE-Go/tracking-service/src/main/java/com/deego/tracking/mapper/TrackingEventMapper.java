package com.deego.tracking.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.tracking.domain.TrackingEvent;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TrackingEventMapper extends BaseMapper<TrackingEvent> {
}