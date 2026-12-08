package com.deego.ai_agent_service.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.deego.ai_agent_service.domain.ChatSession;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ChatSessionMapper extends BaseMapper<ChatSession> {
}