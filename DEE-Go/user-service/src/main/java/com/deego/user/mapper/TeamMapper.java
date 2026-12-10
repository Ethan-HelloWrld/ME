package com.deego.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.user.domain.Team;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TeamMapper extends BaseMapper<Team> {
}
