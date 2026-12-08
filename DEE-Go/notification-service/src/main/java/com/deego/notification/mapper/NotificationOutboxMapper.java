package com.deego.notification.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.notification.domain.NotificationOutbox;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface NotificationOutboxMapper extends BaseMapper<NotificationOutbox> {
}
