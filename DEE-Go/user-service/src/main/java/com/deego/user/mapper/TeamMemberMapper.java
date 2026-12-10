package com.deego.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.user.domain.TeamMember;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TeamMemberMapper extends BaseMapper<TeamMember> {
}
