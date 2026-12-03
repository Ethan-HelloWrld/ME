package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Organization;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.LoginRequest;
import com.deego.user.dto.RegisterRequest;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.security.JwtService;
import java.time.LocalDateTime;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private static final Set<String> ROLES = Set.of("CUSTOMER", "COURIER", "MANAGER");

    private final AppUserMapper userMapper;
    private final OrganizationMapper organizationMapper;
    private final OrganizationMemberMapper memberMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(
            AppUserMapper userMapper,
            OrganizationMapper organizationMapper,
            OrganizationMemberMapper memberMapper,
            PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this.userMapper = userMapper;
        this.organizationMapper = organizationMapper;
        this.memberMapper = memberMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String role = req.getRole().trim().toUpperCase();
        if (!ROLES.contains(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid role");
        }

        Long exists = userMapper.selectCount(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, req.getEmail().toLowerCase()));
        if (exists != null && exists > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        AppUser user = new AppUser();
        user.setEmail(req.getEmail().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.getPassword()));
        user.setFullName(req.getFullName());
        user.setRole(role);
        user.setEnabled(true);
        user.setCreatedAt(LocalDateTime.now());
        userMapper.insert(user);

        Long orgId = null;
        String plan = null;
        if (req.getOrganizationName() != null && !req.getOrganizationName().isBlank()) {
            Organization org = new Organization();
            org.setName(req.getOrganizationName().trim());
            org.setPlan("SMALL");
            org.setCreatedAt(LocalDateTime.now());
            organizationMapper.insert(org);
            orgId = org.getId();
            plan = org.getPlan();

            OrganizationMember member = new OrganizationMember();
            member.setOrganizationId(orgId);
            member.setUserId(user.getId());
            member.setMemberRole("OWNER");
            memberMapper.insert(member);
        }

        return toAuthResponse(user, orgId, plan);
    }

    public AuthResponse login(LoginRequest req) {
        AppUser user = userMapper.selectOne(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, req.getEmail().toLowerCase()));
        if (user == null || !Boolean.TRUE.equals(user.getEnabled())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
        if (!passwordEncoder.matches(req.getPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        OrganizationMember membership = memberMapper.selectOne(
                new LambdaQueryWrapper<OrganizationMember>().eq(OrganizationMember::getUserId, user.getId()));
        Long orgId = null;
        String plan = null;
        if (membership != null) {
            orgId = membership.getOrganizationId();
            Organization org = organizationMapper.selectById(orgId);
            if (org != null) {
                plan = org.getPlan();
            }
        }
        return toAuthResponse(user, orgId, plan);
    }

    private AuthResponse toAuthResponse(AppUser user, Long orgId, String plan) {
        String token = jwtService.createToken(user.getId(), user.getEmail(), user.getRole(), orgId, plan);
        AuthResponse res = new AuthResponse();
        res.setAccessToken(token);
        res.setUserId(user.getId());
        res.setEmail(user.getEmail());
        res.setRole(user.getRole());
        res.setOrganizationId(orgId);
        res.setPlan(plan);
        return res;
    }
}