package com.deego.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.user.domain.AccessSession;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AccessSessionMapper extends BaseMapper<AccessSession> {
}
