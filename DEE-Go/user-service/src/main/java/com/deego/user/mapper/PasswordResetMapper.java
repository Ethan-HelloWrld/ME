package com.deego.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.user.domain.PasswordReset;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PasswordResetMapper extends BaseMapper<PasswordReset> {
}
