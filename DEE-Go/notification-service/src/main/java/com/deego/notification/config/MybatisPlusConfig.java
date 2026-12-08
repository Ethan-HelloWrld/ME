package com.deego.notification.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.notification.mapper")
public class MybatisPlusConfig {
}
