package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Organization;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.domain.RefreshToken;
import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.LoginRequest;
import com.deego.user.dto.RegisterRequest;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.mapper.RefreshTokenMapper;
import com.deego.user.security.JwtService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private static final Set<String> ROLES = Set.of("CUSTOMER", "COURIER", "MANAGER");
    private static final int REFRESH_DAYS = 14;

    private final AppUserMapper userMapper;
    private final OrganizationMapper organizationMapper;
    private final OrganizationMemberMapper memberMapper;
    private final RefreshTokenMapper refreshTokenMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final SecureRandom random = new SecureRandom();

    public AuthService(
            AppUserMapper userMapper,
            OrganizationMapper organizationMapper,
            OrganizationMemberMapper memberMapper,
            RefreshTokenMapper refreshTokenMapper,
            PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this.userMapper = userMapper;
        this.organizationMapper = organizationMapper;
        this.memberMapper = memberMapper;
        this.refreshTokenMapper = refreshTokenMapper;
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

    @Transactional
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

    @Transactional
    public AuthResponse refresh(String refreshToken) {
        RefreshToken row = requireLive(refreshToken);
        AppUser user = userMapper.selectById(row.getUserId());
        if (user == null || !Boolean.TRUE.equals(user.getEnabled())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
        }
        revoke(row);
        return toAuthResponse(user, organizationId(user.getId()), plan(user.getId()));
    }

    @Transactional
    public void logout(String refreshToken) {
        revoke(requireLive(refreshToken));
    }

    private Long organizationId(Long userId) {
        OrganizationMember membership = membership(userId);
        return membership == null ? null : membership.getOrganizationId();
    }

    private String plan(Long userId) {
        OrganizationMember membership = membership(userId);
        if (membership == null) {
            return null;
        }
        Organization org = organizationMapper.selectById(membership.getOrganizationId());
        return org == null ? null : org.getPlan();
    }

    private OrganizationMember membership(Long userId) {
        return memberMapper.selectOne(
                new LambdaQueryWrapper<OrganizationMember>().eq(OrganizationMember::getUserId, userId));
    }

    private RefreshToken requireLive(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
        }
        RefreshToken row = refreshTokenMapper.selectOne(
                new LambdaQueryWrapper<RefreshToken>().eq(RefreshToken::getTokenHash, sha256(refreshToken.trim())));
        if (row == null || Boolean.TRUE.equals(row.getRevoked())
                || row.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
        }
        return row;
    }

    private void revoke(RefreshToken row) {
        row.setRevoked(true);
        refreshTokenMapper.updateById(row);
    }

    private String issueRefreshToken(Long userId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String raw = HexFormat.of().formatHex(bytes);
        RefreshToken row = new RefreshToken();
        row.setUserId(userId);
        row.setTokenHash(sha256(raw));
        row.setExpiresAt(LocalDateTime.now().plusDays(REFRESH_DAYS));
        row.setRevoked(false);
        refreshTokenMapper.insert(row);
        return raw;
    }

    private static String sha256(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    private AuthResponse toAuthResponse(AppUser user, Long orgId, String plan) {
        String token = jwtService.createToken(user.getId(), user.getEmail(), user.getRole(), orgId, plan);
        AuthResponse res = new AuthResponse();
        res.setAccessToken(token);
        res.setRefreshToken(issueRefreshToken(user.getId()));
        res.setUserId(user.getId());
        res.setEmail(user.getEmail());
        res.setRole(user.getRole());
        res.setOrganizationId(orgId);
        res.setPlan(plan);
        return res;
    }
}