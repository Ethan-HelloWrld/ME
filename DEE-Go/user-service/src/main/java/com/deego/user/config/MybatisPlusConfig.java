package com.deego.user.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

/**
 * On Spring Boot 3, mybatis-plus-spring-boot3-starter builds the SqlSessionFactory for us
 * (it reads the mybatis-plus.* lines in application.properties).
 * All we have to do is tell it which package holds our mapper interfaces.
 *
 * (On Boot 4 we had to build the SqlSessionFactory by hand; that is no longer needed.)
 */
@Configuration
@MapperScan("com.deego.user.mapper")
public class MybatisPlusConfig {
}
