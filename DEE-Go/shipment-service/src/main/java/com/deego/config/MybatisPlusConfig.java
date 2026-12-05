package com.deego.shipment.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.shipment.mapper")
public class MybatisPlusConfig {
}