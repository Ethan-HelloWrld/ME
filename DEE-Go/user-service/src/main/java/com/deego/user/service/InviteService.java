package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.deego.user.domain.AccountInvite;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Branch;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.domain.Team;
import com.deego.user.domain.TeamMember;
import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.ClaimInviteRequest;
import com.deego.user.dto.CreateBranchRequest;
import com.deego.user.dto.CreateInviteRequest;
import com.deego.user.dto.InviteResponse;
import com.deego.user.mail.SesMailSender;
import com.deego.user.mapper.AccountInviteMapper;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.BranchMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.mapper.TeamMapper;
import com.deego.user.mapper.TeamMemberMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class InviteService {

    private static final Logger log = LoggerFactory.getLogger(InviteService.class);
    private static final Set<String> ROLES = Set.of("MANAGER", "STAFF", "COURIER");
    private static final int INVITE_DAYS = 7;

    private final AuthService authService;
    private final BranchService branchService;
    private final AccountInviteMapper inviteMapper;
    private final AppUserMapper userMapper;
    private final BranchMapper branchMapper;
    private final TeamMapper teamMapper;
    private final TeamMemberMapper teamMemberMapper;
    private final OrganizationMemberMapper memberMapper;
    private final SesMailSender mailSender;
    private final PasswordEncoder passwordEncoder;
    private final ActivityService activityService;
    private final RestClient http;
    private final String fleetUrl;
    private final SecureRandom random = new SecureRandom();

    public InviteService(AuthService authService,
            BranchService branchService,
            AccountInviteMapper inviteMapper,
            AppUserMapper userMapper,
            BranchMapper branchMapper,
            TeamMapper teamMapper,
            TeamMemberMapper teamMemberMapper,
            OrganizationMemberMapper memberMapper,
            SesMailSender mailSender,
            PasswordEncoder passwordEncoder,
            ActivityService activityService,
            RestClient.Builder restClientBuilder,
            @Value("${fleet.service-url:http://localhost:8085}") String fleetUrl) {
        this.authService = authService;
        this.branchService = branchService;
        this.inviteMapper = inviteMapper;
        this.userMapper = userMapper;
        this.branchMapper = branchMapper;
        this.teamMapper = teamMapper;
        this.teamMemberMapper = teamMemberMapper;
        this.memberMapper = memberMapper;
        this.mailSender = mailSender;
        this.passwordEncoder = passwordEncoder;
        this.activityService = activityService;
        this.http = restClientBuilder.build();
        this.fleetUrl = fleetUrl;
    }

    @Transactional
    public InviteDraft createBranch(String authorization, CreateBranchRequest request) {
        AppUser caller = authService.requireCaller(authorization);
        OrganizationMember owner = requireOwner(caller);
        com.deego.user.dto.BranchResponse branch = branchService.openBranch(
                owner.getOrganizationId(), request.getName());
        InviteDraft draft = store(caller, requireBranch(branch.getId()), "MANAGER",
                request.getManagerEmail(), request.getManagerName());
        activityService.record(draft.getResponse().getOrganizationId(), draft.getResponse().getBranchId(),
                caller.getId(), branchService.teamRoleFor(caller.getId()), "OPEN_BRANCH", "BRANCH",
                String.valueOf(draft.getResponse().getBranchId()),
                "Opened " + request.getName().trim());
        return draft;
    }

    @Transactional
    public InviteDraft invite(String authorization, CreateInviteRequest request) {
        AppUser caller = authService.requireCaller(authorization);
        Branch branch = requireBranch(request.getBranchId());
        String role = request.getRole().trim().toUpperCase();
        if (!ROLES.contains(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be MANAGER, STAFF, or COURIER");
        }
        assertCanInvite(caller, branch, role);
        InviteDraft draft = store(caller, branch, role, request.getEmail(), request.getFullName());
        activityService.record(branch.getOrganizationId(), branch.getId(), caller.getId(),
                branchService.teamRoleFor(caller.getId()), "INVITE", "ACCOUNT",
                String.valueOf(draft.getResponse().getId()),
                "Invited " + request.getFullName().trim() + " as " + role);
        return draft;
    }

    public void send(InviteDraft draft) {
        if (draft == null || draft.getToken() == null) {
            return;
        }
        InviteResponse invite = draft.getResponse();
        String role = invite.getRole().toLowerCase();
        try {
            mailSender.send(
                    invite.getEmail(),
                    "You've been invited to DEE-Go",
                    "You are invited to join DEE-Go as a " + role + ".\n"
                            + "Your name is already set as " + invite.getFullName() + ".\n"
                            + "Use this code to claim your account. It expires in 7 days.\n\n"
                            + draft.getToken());
        } catch (RuntimeException ex) {
            log.warn("Invite mail was not accepted: {}", ex.toString());
        }
    }

    public List<InviteResponse> list(String authorization, Long branchId) {
        AppUser caller = authService.requireCaller(authorization);
        Branch branch = requireBranch(branchId);
        assertCanRead(caller, branch);
        return inviteMapper.selectList(
                new LambdaQueryWrapper<AccountInvite>()
                        .eq(AccountInvite::getBranchId, branchId)
                        .eq(AccountInvite::getStatus, "PENDING")
                        .orderByAsc(AccountInvite::getId))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public AuthResponse claim(ClaimInviteRequest request) {
        AccountInvite invite = inviteMapper.selectOne(
                new LambdaQueryWrapper<AccountInvite>()
                        .eq(AccountInvite::getTokenHash, sha256(request.getToken().trim()))
                        .eq(AccountInvite::getStatus, "PENDING"));
        if (invite == null || invite.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid invite");
        }
        String email = invite.getEmail().toLowerCase();
        Long existing = userMapper.selectCount(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, email));
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        AppUser user = new AppUser();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setFullName(invite.getFullName());
        user.setRole(invite.getMemberRole());
        user.setEnabled(true);
        user.setEmailVerified(true);
        user.setCreatedAt(LocalDateTime.now());
        userMapper.insert(user);

        OrganizationMember membership = new OrganizationMember();
        membership.setOrganizationId(invite.getOrganizationId());
        membership.setUserId(user.getId());
        membership.setMemberRole("MEMBER");
        memberMapper.insert(membership);

        TeamMember teamMember = new TeamMember();
        teamMember.setTeamId(invite.getTeamId());
        teamMember.setUserId(user.getId());
        teamMember.setMemberRole(invite.getMemberRole());
        teamMemberMapper.insert(teamMember);

        invite.setStatus("CLAIMED");
        invite.setClaimedAt(LocalDateTime.now());
        inviteMapper.updateById(invite);
        activityService.record(invite.getOrganizationId(), invite.getBranchId(), user.getId(),
                invite.getMemberRole(), "CLAIM_INVITE", "ACCOUNT", String.valueOf(user.getId()),
                "Claimed the " + invite.getMemberRole() + " invite");
        return authService.startSession(user);
    }

    public void ensureCourier(AuthResponse response) {
        if (response == null || response.getUserId() == null || !"COURIER".equals(response.getRole())) {
            return;
        }
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("userId", response.getUserId());
            if (response.getOrganizationId() != null) {
                body.put("organizationId", response.getOrganizationId());
            }
            if (response.getBranchId() != null) {
                body.put("branchId", response.getBranchId());
            }
            http.post()
                    .uri(fleetUrl + "/fleet/couriers")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RuntimeException ex) {
            log.warn("Courier record was not opened for user {}: {}", response.getUserId(), ex.toString());
        }
    }

    private InviteDraft store(AppUser caller, Branch branch, String role, String email, String fullName) {
        String normalized = email.trim().toLowerCase();
        Long existing = userMapper.selectCount(
                new LambdaQueryWrapper<AppUser>().eq(AppUser::getEmail, normalized));
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        inviteMapper.update(null, new LambdaUpdateWrapper<AccountInvite>()
                .eq(AccountInvite::getEmail, normalized)
                .eq(AccountInvite::getStatus, "PENDING")
                .set(AccountInvite::getStatus, "REVOKED"));
        if ("MANAGER".equals(role)) {
            if (Boolean.TRUE.equals(branch.getMainBranch())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The main branch is managed by the owner");
            }
            Team team = teamFor(branch.getId());
            Long managers = teamMemberMapper.selectCount(
                    new LambdaQueryWrapper<TeamMember>()
                            .eq(TeamMember::getTeamId, team.getId())
                            .eq(TeamMember::getMemberRole, "MANAGER"));
            Long pending = inviteMapper.selectCount(
                    new LambdaQueryWrapper<AccountInvite>()
                            .eq(AccountInvite::getTeamId, team.getId())
                            .eq(AccountInvite::getMemberRole, "MANAGER")
                            .eq(AccountInvite::getStatus, "PENDING"));
            if ((managers != null && managers > 0) || (pending != null && pending > 0)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This branch already has a manager");
            }
        }
        Team team = teamFor(branch.getId());
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        AccountInvite invite = new AccountInvite();
        invite.setOrganizationId(branch.getOrganizationId());
        invite.setBranchId(branch.getId());
        invite.setTeamId(team.getId());
        invite.setEmail(normalized);
        invite.setFullName(fullName.trim());
        invite.setMemberRole(role);
        invite.setTokenHash(sha256(token));
        invite.setStatus("PENDING");
        invite.setExpiresAt(LocalDateTime.now().plusDays(INVITE_DAYS));
        invite.setInvitedByUserId(caller.getId());
        invite.setCreatedAt(LocalDateTime.now());
        inviteMapper.insert(invite);
        return new InviteDraft(token, toResponse(invite));
    }

    private void assertCanInvite(AppUser caller, Branch branch, String role) {
        OrganizationMember membership = organization(caller.getId());
        if (membership == null || !membership.getOrganizationId().equals(branch.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        TeamMember teamMember = teamMembership(caller.getId());
        if (teamMember == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if ("OWNER".equals(teamMember.getMemberRole())) {
            return;
        }
        if ("MANAGER".equals(teamMember.getMemberRole())) {
            Team team = teamMapper.selectById(teamMember.getTeamId());
            if (team == null || !team.getBranchId().equals(branch.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
            if ("MANAGER".equals(role)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A manager cannot invite another manager");
            }
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
    }

    private void assertCanRead(AppUser caller, Branch branch) {
        OrganizationMember membership = organization(caller.getId());
        if (membership == null || !membership.getOrganizationId().equals(branch.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        TeamMember teamMember = teamMembership(caller.getId());
        if (teamMember == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if ("OWNER".equals(teamMember.getMemberRole())) {
            return;
        }
        if ("MANAGER".equals(teamMember.getMemberRole())) {
            Team team = teamMapper.selectById(teamMember.getTeamId());
            if (team != null && team.getBranchId().equals(branch.getId())) {
                return;
            }
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
    }

    private OrganizationMember requireOwner(AppUser caller) {
        OrganizationMember membership = organization(caller.getId());
        TeamMember teamMember = teamMembership(caller.getId());
        if (membership == null || teamMember == null || !"OWNER".equals(teamMember.getMemberRole())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner can open a branch");
        }
        return membership;
    }

    private Branch requireBranch(Long branchId) {
        Branch branch = branchMapper.selectById(branchId);
        if (branch == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown branch");
        }
        return branch;
    }

    private Team teamFor(Long branchId) {
        List<Team> teams = teamMapper.selectList(
                new LambdaQueryWrapper<Team>()
                        .eq(Team::getBranchId, branchId)
                        .orderByAsc(Team::getId)
                        .last("LIMIT 1"));
        if (teams.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Branch has no team");
        }
        return teams.get(0);
    }

    private OrganizationMember organization(Long userId) {
        return memberMapper.selectOne(
                new LambdaQueryWrapper<OrganizationMember>().eq(OrganizationMember::getUserId, userId));
    }

    private TeamMember teamMembership(Long userId) {
        List<TeamMember> rows = teamMemberMapper.selectList(
                new LambdaQueryWrapper<TeamMember>()
                        .eq(TeamMember::getUserId, userId)
                        .orderByAsc(TeamMember::getId)
                        .last("LIMIT 1"));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private InviteResponse toResponse(AccountInvite invite) {
        InviteResponse response = new InviteResponse();
        response.setId(invite.getId());
        response.setOrganizationId(invite.getOrganizationId());
        response.setBranchId(invite.getBranchId());
        response.setTeamId(invite.getTeamId());
        response.setEmail(invite.getEmail());
        response.setFullName(invite.getFullName());
        response.setRole(invite.getMemberRole());
        response.setStatus(invite.getStatus());
        response.setExpiresAt(invite.getExpiresAt());
        return response;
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
}
