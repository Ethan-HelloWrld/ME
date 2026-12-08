package com.deego.ai_agent_service.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@MapperScan("com.deego.ai_agent_service.mapper")
public class MybatisPlusConfig {
}