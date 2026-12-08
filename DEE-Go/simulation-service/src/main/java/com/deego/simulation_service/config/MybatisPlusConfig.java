package com.deego.simulation_service.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.simulation_service.mapper")
public class MybatisPlusConfig {
}