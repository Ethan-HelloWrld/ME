package com.deego.notification.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.notification.domain.WebhookDelivery;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface WebhookDeliveryMapper extends BaseMapper<WebhookDelivery> {
}
