package com.deego.warehouse_service.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.warehouse_service.mapper")
public class MybatisPlusConfig {
}