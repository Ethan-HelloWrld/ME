package com.deego.fleet_service.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.fleet_service.mapper")
public class MybatisPlusConfig {
}