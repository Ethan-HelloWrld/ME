package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.deego.user.domain.AccessSession;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Organization;
import com.deego.user.domain.EmailVerification;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.domain.PasswordReset;
import com.deego.user.domain.RefreshToken;
import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.LoginRequest;
import com.deego.user.dto.RegisterRequest;
import com.deego.user.mapper.AccessSessionMapper;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mail.SesMailSender;
import com.deego.user.mapper.EmailVerificationMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.mapper.PasswordResetMapper;
import com.deego.user.mapper.RefreshTokenMapper;
import com.deego.user.security.IssuedToken;
import com.deego.user.security.JwtService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final Set<String> ROLES = Set.of("CUSTOMER", "COURIER", "MANAGER");
    private static final int REFRESH_DAYS = 14;
    private static final int RESET_MINUTES = 15;
    private static final int VERIFY_HOURS = 24;

    private final AppUserMapper userMapper;
    private final OrganizationMapper organizationMapper;
    private final OrganizationMemberMapper memberMapper;
    private final RefreshTokenMapper refreshTokenMapper;
    private final AccessSessionMapper accessSessionMapper;
    private final PasswordResetMapper passwordResetMapper;
    private final EmailVerificationMapper emailVerificationMapper;
    private final SesMailSender mailSender;
    private final BranchService branchService;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final ActivityService activityService;
    private final SecureRandom random = new SecureRandom();

    public AuthService(
            AppUserMapper userMapper,
            OrganizationMapper organizationMapper,
            OrganizationMemberMapper memberMapper,
            RefreshTokenMapper refreshTokenMapper,
            AccessSessionMapper accessSessionMapper,
            PasswordResetMapper passwordResetMapper,
            EmailVerificationMapper emailVerificationMapper,
            SesMailSender mailSender,
            BranchService branchService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Lazy ActivityService activityService) {
        this.userMapper = userMapper;
        this.organizationMapper = organizationMapper;
        this.memberMapper = memberMapper;
        this.refreshTokenMapper = refreshTokenMapper;
        this.accessSessionMapper = accessSessionMapper;
        this.passwordResetMapper = passwordResetMapper;
        this.emailVerificationMapper = emailVerificationMapper;
        this.mailSender = mailSender;
        this.branchService = branchService;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.activityService = activityService;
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
        user.setEmailVerified(false);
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
            branchService.openMainBranch(orgId, user.getId());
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
        AuthResponse response = toAuthResponse(user, orgId, plan);
        activityService.record(response.getOrganizationId(), response.getBranchId(), user.getId(),
                branchService.teamRoleFor(user.getId()), "LOGIN", "ACCOUNT",
                String.valueOf(user.getId()), "Signed in");
        return response;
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
    public void logout(String refreshToken, String authorization) {
        Claims access = accessClaims(authorization);
        RefreshToken row = requireLive(refreshToken);
        if (access.getSubject() == null || !access.getSubject().equals(String.valueOf(row.getUserId()))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
        revoke(row);
        revokeAccess(access, row.getUserId());
        activityService.record(organizationId(row.getUserId()), branchService.branchIdFor(row.getUserId()),
                row.getUserId(), branchService.teamRoleFor(row.getUserId()), "LOGOUT", "ACCOUNT",
                String.valueOf(row.getUserId()), "Signed out");
    }

    public void sendVerification(String email, String token) {
        if (token == null || email == null || email.isBlank()) {
            return;
        }
        try {
            mailSender.send(
                    email.trim().toLowerCase(),
                    "Verify your DEE-Go email",
                    "Use this code to verify your email. It expires in 24 hours.\n\n" + token);
        } catch (RuntimeException ex) {
            log.warn("Verification mail was not accepted: {}", ex.toString());
        }
    }

    @Transactional
    public String prepareVerification(Long userId) {
        if (userId == null) {
            return null;
        }
        AppUser user = userMapper.selectById(userId);
        if (user == null || Boolean.TRUE.equals(user.getEmailVerified())) {
            return null;
        }
        return issueVerification(userId);
    }

    @Transactional
    public String prepareVerificationForEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        AppUser user = userMapper.selectOne(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, email.trim().toLowerCase()));
        if (user == null || !Boolean.TRUE.equals(user.getEnabled())
                || Boolean.TRUE.equals(user.getEmailVerified())) {
            return null;
        }
        return issueVerification(user.getId());
    }

    private String issueVerification(Long userId) {
        LocalDateTime now = LocalDateTime.now();
        emailVerificationMapper.update(null, new LambdaUpdateWrapper<EmailVerification>()
                .eq(EmailVerification::getUserId, userId)
                .isNull(EmailVerification::getUsedAt)
                .set(EmailVerification::getUsedAt, now));
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        EmailVerification row = new EmailVerification();
        row.setUserId(userId);
        row.setTokenHash(sha256(token));
        row.setExpiresAt(now.plusHours(VERIFY_HOURS));
        emailVerificationMapper.insert(row);
        return token;
    }

    @Transactional
    public void verifyEmail(String token) {
        EmailVerification row = emailVerificationMapper.selectOne(
                new LambdaQueryWrapper<EmailVerification>()
                        .eq(EmailVerification::getTokenHash, sha256(token.trim()))
                        .isNull(EmailVerification::getUsedAt));
        if (row == null || row.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid verification code");
        }
        AppUser user = userMapper.selectById(row.getUserId());
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid verification code");
        }
        user.setEmailVerified(true);
        userMapper.updateById(user);
        row.setUsedAt(LocalDateTime.now());
        emailVerificationMapper.updateById(row);
    }

    public void sendResetMail(String email, String token) {
        if (token == null || email == null || email.isBlank()) {
            return;
        }
        try {
            mailSender.send(
                    email.trim().toLowerCase(),
                    "Reset your DEE-Go password",
                    "Use this code to set a new password. It expires in 15 minutes.\n\n" + token);
        } catch (RuntimeException ex) {
            log.warn("Password reset mail was not accepted: {}", ex.toString());
        }
    }

    @Transactional
    public void reset(String token, String password) {
        PasswordReset row = passwordResetMapper.selectOne(
                new LambdaQueryWrapper<PasswordReset>()
                        .eq(PasswordReset::getTokenHash, sha256(token.trim()))
                        .isNull(PasswordReset::getUsedAt));
        if (row == null || row.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid reset token");
        }
        AppUser user = userMapper.selectById(row.getUserId());
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid reset token");
        }
        user.setPasswordHash(passwordEncoder.encode(password));
        userMapper.updateById(user);
        row.setUsedAt(LocalDateTime.now());
        passwordResetMapper.updateById(row);
        revokeAll(user.getId());
        activityService.record(organizationId(user.getId()), branchService.branchIdFor(user.getId()),
                user.getId(), branchService.teamRoleFor(user.getId()), "CHANGE_PASSWORD", "ACCOUNT",
                String.valueOf(user.getId()), "Changed the password");
    }

    public AppUser requireCaller(String authorization) {
        Claims claims = accessClaims(authorization);
        String jti = claims.getId();
        if (jti == null || jti.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
        requireLiveAccess(jti);
        long userId;
        try {
            userId = Long.parseLong(claims.getSubject());
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
        AppUser user = userMapper.selectById(userId);
        if (user == null || !Boolean.TRUE.equals(user.getEnabled())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
        return user;
    }

    public AuthResponse startSession(AppUser user) {
        return toAuthResponse(user, organizationId(user.getId()), plan(user.getId()));
    }

    public void requireLiveAccess(String jti) {
        AccessSession session = accessSessionMapper.selectById(jti);
        if (session == null || Boolean.TRUE.equals(session.getRevoked())
                || session.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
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

    @Transactional
    public String prepareReset(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        AppUser user = userMapper.selectOne(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, email.trim().toLowerCase()));
        if (user == null || !Boolean.TRUE.equals(user.getEnabled())) {
            return null;
        }
        LocalDateTime now = LocalDateTime.now();
        passwordResetMapper.update(null, new LambdaUpdateWrapper<PasswordReset>()
                .eq(PasswordReset::getUserId, user.getId())
                .isNull(PasswordReset::getUsedAt)
                .set(PasswordReset::getUsedAt, now));
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        PasswordReset row = new PasswordReset();
        row.setUserId(user.getId());
        row.setTokenHash(sha256(token));
        row.setExpiresAt(now.plusMinutes(RESET_MINUTES));
        passwordResetMapper.insert(row);
        return token;
    }

    public void revokeSessions(Long userId) {
        revokeAll(userId);
    }

    private void revokeAll(Long userId) {
        refreshTokenMapper.update(null, new LambdaUpdateWrapper<RefreshToken>()
                .eq(RefreshToken::getUserId, userId)
                .set(RefreshToken::getRevoked, true));
        accessSessionMapper.update(null, new LambdaUpdateWrapper<AccessSession>()
                .eq(AccessSession::getUserId, userId)
                .set(AccessSession::getRevoked, true));
    }

    private void revoke(RefreshToken row) {
        row.setRevoked(true);
        refreshTokenMapper.updateById(row);
    }

    private Claims accessClaims(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
        String token = authorization.substring("Bearer ".length()).trim();
        try {
            return jwtService.parse(token);
        } catch (JwtException | IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token");
        }
    }

    private void revokeAccess(Claims access, Long userId) {
        String jti = access.getId();
        if (jti == null || jti.isBlank()) {
            return;
        }
        AccessSession session = accessSessionMapper.selectById(jti);
        if (session == null) {
            session = new AccessSession();
            session.setJti(jti);
            session.setUserId(userId);
            session.setExpiresAt(LocalDateTime.ofInstant(access.getExpiration().toInstant(), java.time.ZoneId.systemDefault()));
            session.setRevoked(true);
            accessSessionMapper.insert(session);
            return;
        }
        session.setRevoked(true);
        accessSessionMapper.updateById(session);
    }

    private void saveSession(Long userId, IssuedToken issued) {
        AccessSession session = new AccessSession();
        session.setJti(issued.getJti());
        session.setUserId(userId);
        session.setExpiresAt(issued.getExpiresAt());
        session.setRevoked(false);
        accessSessionMapper.insert(session);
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
        Long branchId = branchService.branchIdFor(user.getId());
        String teamRole = branchService.teamRoleFor(user.getId());
        IssuedToken issued = jwtService.createToken(
                user.getId(), user.getEmail(), user.getRole(), orgId, plan, branchId, teamRole);
        saveSession(user.getId(), issued);
        AuthResponse res = new AuthResponse();
        res.setAccessToken(issued.getToken());
        res.setRefreshToken(issueRefreshToken(user.getId()));
        res.setUserId(user.getId());
        res.setEmail(user.getEmail());
        res.setRole(user.getRole());
        res.setOrganizationId(orgId);
        res.setPlan(plan);
        res.setBranchId(branchId);
        res.setTeamId(branchService.teamIdFor(user.getId()));
        res.setEmailVerified(Boolean.TRUE.equals(user.getEmailVerified()));
        return res;
    }
}