package com.deego.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.user.domain.EmailVerification;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface EmailVerificationMapper extends BaseMapper<EmailVerification> {
}
