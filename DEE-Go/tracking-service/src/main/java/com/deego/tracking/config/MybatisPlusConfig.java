package com.deego.tracking.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.tracking.mapper")
public class MybatisPlusConfig {
}