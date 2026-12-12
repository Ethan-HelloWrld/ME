package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.deego.user.domain.AccountInvite;
import com.deego.user.domain.ActivityEvent;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Branch;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.domain.Team;
import com.deego.user.domain.TeamMember;
import com.deego.user.dto.AccountResponse;
import com.deego.user.dto.ActivityResponse;
import com.deego.user.dto.BranchMove;
import com.deego.user.dto.BranchResponse;
import com.deego.user.dto.DeleteBranchRequest;
import com.deego.user.dto.MoveAccountRequest;
import com.deego.user.mapper.AccountInviteMapper;
import com.deego.user.mapper.ActivityEventMapper;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.BranchMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.mapper.TeamMapper;
import com.deego.user.mapper.TeamMemberMapper;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountService {

    private static final Logger log = LoggerFactory.getLogger(AccountService.class);

    private final AuthService authService;
    private final BranchService branchService;
    private final AppUserMapper userMapper;
    private final BranchMapper branchMapper;
    private final OrganizationMapper organizationMapper;
    private final OrganizationMemberMapper memberMapper;
    private final TeamMapper teamMapper;
    private final TeamMemberMapper teamMemberMapper;
    private final AccountInviteMapper inviteMapper;
    private final ActivityEventMapper activityMapper;
    private final ActivityService activityService;
    private final RestClient http;
    private final String fleetUrl;

    public AccountService(AuthService authService,
            BranchService branchService,
            AppUserMapper userMapper,
            BranchMapper branchMapper,
            OrganizationMapper organizationMapper,
            OrganizationMemberMapper memberMapper,
            TeamMapper teamMapper,
            TeamMemberMapper teamMemberMapper,
            AccountInviteMapper inviteMapper,
            ActivityEventMapper activityMapper,
            ActivityService activityService,
            RestClient.Builder restClientBuilder,
            @Value("${fleet.service-url:http://localhost:8085}") String fleetUrl) {
        this.authService = authService;
        this.branchService = branchService;
        this.userMapper = userMapper;
        this.branchMapper = branchMapper;
        this.organizationMapper = organizationMapper;
        this.memberMapper = memberMapper;
        this.teamMapper = teamMapper;
        this.teamMemberMapper = teamMemberMapper;
        this.inviteMapper = inviteMapper;
        this.activityMapper = activityMapper;
        this.activityService = activityService;
        this.http = restClientBuilder.build();
        this.fleetUrl = fleetUrl;
    }

    public List<BranchResponse> listBranches(String authorization, Long organizationId) {
        AppUser caller = authService.requireCaller(authorization);
        OrganizationMember membership = organization(caller.getId());
        TeamMember teamMember = teamMembership(caller.getId());
        if (membership == null || teamMember == null
                || !membership.getOrganizationId().equals(organizationId)) {
            if (organizationMapper.selectById(organizationId) == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown organization");
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        String role = teamMember.getMemberRole();
        if (!"OWNER".equals(role) && !"MANAGER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        List<BranchResponse> branches = branchService.list(organizationId);
        if ("OWNER".equals(role)) {
            return branches;
        }
        Team team = teamMapper.selectById(teamMember.getTeamId());
        if (team == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        Long branchId = team.getBranchId();
        List<BranchResponse> own = new ArrayList<>();
        for (BranchResponse branch : branches) {
            if (branchId.equals(branch.getId())) {
                own.add(branch);
            }
        }
        return own;
    }

    public List<ActivityResponse> listActivity(String authorization, LocalDate day, Long branchId) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        AppUser caller = authService.requireCaller(authorization);
        OrganizationMember membership = organization(caller.getId());
        TeamMember teamMember = teamMembership(caller.getId());
        if (membership == null || teamMember == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        String role = teamMember.getMemberRole();
        if (!"OWNER".equals(role) && !"MANAGER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        Long scope = branchId;
        if ("MANAGER".equals(role)) {
            Team team = teamMapper.selectById(teamMember.getTeamId());
            if (team == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
            }
            if (branchId != null && !branchId.equals(team.getBranchId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
            scope = team.getBranchId();
        } else if (branchId != null) {
            Branch branch = requireBranch(branchId);
            if (!membership.getOrganizationId().equals(branch.getOrganizationId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
        }
        LocalDateTime start = day.atStartOfDay();
        LocalDateTime end = day.plusDays(1).atStartOfDay();
        LambdaQueryWrapper<ActivityEvent> query = new LambdaQueryWrapper<ActivityEvent>()
                .eq(ActivityEvent::getOrganizationId, membership.getOrganizationId())
                .ge(ActivityEvent::getOccurredAt, start)
                .lt(ActivityEvent::getOccurredAt, end)
                .orderByAsc(ActivityEvent::getOccurredAt)
                .orderByAsc(ActivityEvent::getId);
        if (scope != null) {
            query.eq(ActivityEvent::getBranchId, scope);
        }
        List<ActivityResponse> responses = new ArrayList<>();
        for (ActivityEvent event : activityMapper.selectList(query)) {
            responses.add(toActivity(event));
        }
        return responses;
    }

    public List<AccountResponse> list(String authorization, Long branchId) {
        AppUser caller = authService.requireCaller(authorization);
        Branch branch = requireBranch(branchId);
        assertCanRead(caller, branch);
        Team team = teamFor(branch.getId());
        List<TeamMember> members = teamMemberMapper.selectList(
                new LambdaQueryWrapper<TeamMember>()
                        .eq(TeamMember::getTeamId, team.getId())
                        .orderByAsc(TeamMember::getId));
        List<AccountResponse> responses = new ArrayList<>();
        for (TeamMember member : members) {
            AppUser user = userMapper.selectById(member.getUserId());
            if (user != null) {
                responses.add(toResponse(user, member, branch));
            }
        }
        return responses;
    }

    @Transactional
    public AccountResponse deactivate(String authorization, Long userId) {
        AppUser caller = authService.requireCaller(authorization);
        TeamMember callerMember = requireManagerOrOwner(caller);
        AppUser target = userMapper.selectById(userId);
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        TeamMember targetMember = teamMembership(target.getId());
        if (targetMember == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        Team targetTeam = teamMapper.selectById(targetMember.getTeamId());
        if (targetTeam == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        Branch branch = requireBranch(targetTeam.getBranchId());
        OrganizationMember callerOrg = organization(caller.getId());
        if (callerOrg == null || !callerOrg.getOrganizationId().equals(branch.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        String targetRole = targetMember.getMemberRole();
        if ("OWNER".equals(targetRole)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The owner stays active");
        }
        if ("MANAGER".equals(targetRole)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Choose a new manager before deactivating this one");
        }
        if ("MANAGER".equals(callerMember.getMemberRole())) {
            Team callerTeam = teamMapper.selectById(callerMember.getTeamId());
            if (callerTeam == null || !callerTeam.getBranchId().equals(branch.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
            }
        }
        target.setEnabled(false);
        userMapper.updateById(target);
        authService.revokeSessions(target.getId());
        activityService.record(branch.getOrganizationId(), branch.getId(), caller.getId(),
                callerMember.getMemberRole(), "DEACTIVATE_ACCOUNT", "ACCOUNT",
                String.valueOf(target.getId()), "Deactivated " + target.getFullName());
        return toResponse(target, targetMember, branch);
    }

    @Transactional
    public AccountResponse move(String authorization, Long userId, MoveAccountRequest request) {
        AppUser caller = authService.requireCaller(authorization);
        AppUser target = userMapper.selectById(userId);
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        TeamMember targetMember = teamMembership(target.getId());
        if (targetMember == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        Team targetTeam = teamMapper.selectById(targetMember.getTeamId());
        if (targetTeam == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        Branch source = requireBranch(targetTeam.getBranchId());
        OrganizationMember owner = requireOwner(caller, "Only the owner can move an account");
        if (!owner.getOrganizationId().equals(source.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        String role = targetMember.getMemberRole();
        if ("OWNER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The owner stays on the main branch");
        }
        if ("COURIER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A courier moves when their branch is deleted");
        }
        if (!"STAFF".equals(role) && !"MANAGER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That account cannot be moved");
        }
        if ("MANAGER".equals(role) && Boolean.TRUE.equals(source.getMainBranch())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The main branch is managed by the owner");
        }
        Branch destination = requireBranch(request.getBranchId());
        if (!destination.getOrganizationId().equals(source.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a branch in this organization");
        }
        if (destination.getId().equals(source.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That account is already on this branch");
        }
        if ("STAFF".equals(role) && request.getReplacementUserId() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A replacement is only for a manager");
        }
        if ("STAFF".equals(role) && !managed(destination, new HashSet<>())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That branch has no manager");
        }
        if ("MANAGER".equals(role)) {
            long others = seatedManagers(targetTeam.getId()) - 1;
            if (others > 0) {
                if (request.getReplacementUserId() != null) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "This branch already has a manager");
                }
            } else if (request.getReplacementUserId() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Choose a new manager before moving this one");
            } else {
                promoteReplacement(targetTeam, target.getId(), request.getReplacementUserId());
            }
        }
        String nextRole = role;
        if ("MANAGER".equals(role)) {
            nextRole = managed(destination, new HashSet<>()) ? "STAFF" : "MANAGER";
        }
        place(target, targetMember, destination, nextRole);
        String actorRole = branchService.teamRoleFor(caller.getId());
        activityService.record(source.getOrganizationId(), source.getId(), caller.getId(), actorRole,
                "MOVE_ACCOUNT", "ACCOUNT", String.valueOf(target.getId()),
                "Moved " + target.getFullName() + " to branch " + destination.getId());
        activityService.record(destination.getOrganizationId(), destination.getId(), caller.getId(), actorRole,
                "MOVE_ACCOUNT", "ACCOUNT", String.valueOf(target.getId()),
                target.getFullName() + " arrived from branch " + source.getId());
        return toResponse(target, targetMember, destination);
    }

    @Transactional
    public List<CourierPlacement> deleteBranch(String authorization, Long branchId, DeleteBranchRequest request) {
        AppUser caller = authService.requireCaller(authorization);
        Branch branch = requireBranch(branchId);
        OrganizationMember owner = requireOwner(caller, "Only the owner can delete a branch");
        if (!owner.getOrganizationId().equals(branch.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if (Boolean.TRUE.equals(branch.getMainBranch())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The main branch stays");
        }
        String outcome = request.getOutcome().trim().toUpperCase();
        if (!"DEACTIVATE".equals(outcome) && !"MOVE".equals(outcome)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose deactivate or move");
        }
        boolean hasMoves = request.getMoves() != null && !request.getMoves().isEmpty();
        if ("DEACTIVATE".equals(outcome) && hasMoves) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A move list is only for the move outcome");
        }
        Team team = teamFor(branch.getId());
        List<TeamMember> members = teamMemberMapper.selectList(
                new LambdaQueryWrapper<TeamMember>()
                        .eq(TeamMember::getTeamId, team.getId())
                        .orderByAsc(TeamMember::getId));
        List<CourierPlacement> couriers = new ArrayList<>();
        if ("DEACTIVATE".equals(outcome)) {
            for (TeamMember member : members) {
                AppUser user = requireMemberUser(member);
                if ("OWNER".equals(member.getMemberRole())) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The owner stays active");
                }
                user.setEnabled(false);
                userMapper.updateById(user);
                authService.revokeSessions(user.getId());
            }
        } else {
            couriers.addAll(moveEveryone(branch, members, request.getMoves()));
        }
        revokeInvites(branch.getId());
        teamMemberMapper.delete(new LambdaQueryWrapper<TeamMember>().eq(TeamMember::getTeamId, team.getId()));
        teamMapper.deleteById(team.getId());
        branchMapper.deleteById(branch.getId());
        activityService.record(branch.getOrganizationId(), branch.getId(), caller.getId(),
                branchService.teamRoleFor(caller.getId()), "DELETE_BRANCH", "BRANCH",
                String.valueOf(branch.getId()), "Deleted " + branch.getName() + " (" + outcome + ")");
        return couriers;
    }

    public void syncCourierBranches(List<CourierPlacement> placements) {
        if (placements == null) {
            return;
        }
        for (CourierPlacement placement : placements) {
            try {
                Map<String, Object> body = new HashMap<>();
                body.put("userId", placement.getUserId());
                body.put("branchId", placement.getBranchId());
                if (placement.getOrganizationId() != null) {
                    body.put("organizationId", placement.getOrganizationId());
                }
                http.post()
                        .uri(fleetUrl + "/fleet/couriers/relocate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .toBodilessEntity();
            } catch (RuntimeException ex) {
                log.warn("Courier branch was not updated for user {}: {}", placement.getUserId(), ex.toString());
            }
        }
    }

    private List<CourierPlacement> moveEveryone(Branch source, List<TeamMember> members, List<BranchMove> moves) {
        Map<Long, Long> destinations = new HashMap<>();
        if (moves != null) {
            for (BranchMove move : moves) {
                if (destinations.put(move.getUserId(), move.getBranchId()) != null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each account is listed once");
                }
            }
        }
        List<TeamMember> managers = new ArrayList<>();
        List<TeamMember> others = new ArrayList<>();
        for (TeamMember member : members) {
            if (!destinations.containsKey(member.getUserId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a branch for every account");
            }
            if ("MANAGER".equals(member.getMemberRole())) {
                managers.add(member);
            } else {
                others.add(member);
            }
        }
        if (destinations.size() != members.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That account is not on this branch");
        }
        Set<Long> filled = new HashSet<>();
        List<CourierPlacement> couriers = new ArrayList<>();
        List<TeamMember> ordered = new ArrayList<>();
        ordered.addAll(managers);
        ordered.addAll(others);
        for (TeamMember member : ordered) {
            AppUser user = requireMemberUser(member);
            if ("OWNER".equals(member.getMemberRole())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The owner stays on the main branch");
            }
            Branch destination = requireBranch(destinations.get(member.getUserId()));
            if (destination.getId().equals(source.getId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a different branch");
            }
            if (!destination.getOrganizationId().equals(source.getOrganizationId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a branch in this organization");
            }
            String role = member.getMemberRole();
            String nextRole = role;
            if ("MANAGER".equals(role)) {
                nextRole = managed(destination, filled) ? "STAFF" : "MANAGER";
                if ("MANAGER".equals(nextRole)) {
                    filled.add(destination.getId());
                }
            } else if (!managed(destination, filled)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That branch has no manager");
            }
            place(user, member, destination, nextRole);
            if ("COURIER".equals(nextRole)) {
                couriers.add(new CourierPlacement(user.getId(), source.getOrganizationId(), destination.getId()));
            }
        }
        return couriers;
    }

    private void promoteReplacement(Team sourceTeam, Long movingUserId, Long replacementUserId) {
        if (replacementUserId.equals(movingUserId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Choose an active staff member on this branch");
        }
        AppUser replacement = userMapper.selectById(replacementUserId);
        TeamMember member = replacement == null ? null : teamMembership(replacement.getId());
        if (replacement == null || member == null || !sourceTeam.getId().equals(member.getTeamId())
                || !"STAFF".equals(member.getMemberRole()) || !Boolean.TRUE.equals(replacement.getEnabled())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Choose an active staff member on this branch");
        }
        member.setMemberRole("MANAGER");
        teamMemberMapper.updateById(member);
        if (!"MANAGER".equals(replacement.getRole())) {
            replacement.setRole("MANAGER");
            userMapper.updateById(replacement);
        }
        authService.revokeSessions(replacement.getId());
    }

    private void place(AppUser user, TeamMember member, Branch destination, String role) {
        Team team = teamFor(destination.getId());
        member.setTeamId(team.getId());
        member.setMemberRole(role);
        teamMemberMapper.updateById(member);
        if (("STAFF".equals(role) || "MANAGER".equals(role)) && !role.equals(user.getRole())) {
            user.setRole(role);
            userMapper.updateById(user);
        }
        authService.revokeSessions(user.getId());
    }

    private AppUser requireMemberUser(TeamMember member) {
        AppUser user = userMapper.selectById(member.getUserId());
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account");
        }
        return user;
    }

    private boolean managed(Branch branch, Set<Long> filled) {
        if (Boolean.TRUE.equals(branch.getMainBranch()) || filled.contains(branch.getId())) {
            return true;
        }
        Team team = teamFor(branch.getId());
        if (seatedManagers(team.getId()) > 0) {
            return true;
        }
        Long pending = inviteMapper.selectCount(
                new LambdaQueryWrapper<AccountInvite>()
                        .eq(AccountInvite::getTeamId, team.getId())
                        .eq(AccountInvite::getMemberRole, "MANAGER")
                        .eq(AccountInvite::getStatus, "PENDING"));
        return pending != null && pending > 0;
    }

    private long seatedManagers(Long teamId) {
        Long count = teamMemberMapper.selectCount(
                new LambdaQueryWrapper<TeamMember>()
                        .eq(TeamMember::getTeamId, teamId)
                        .eq(TeamMember::getMemberRole, "MANAGER"));
        return count == null ? 0 : count;
    }

    private void revokeInvites(Long branchId) {
        inviteMapper.update(null, new LambdaUpdateWrapper<AccountInvite>()
                .eq(AccountInvite::getBranchId, branchId)
                .eq(AccountInvite::getStatus, "PENDING")
                .set(AccountInvite::getStatus, "REVOKED"));
    }

    private OrganizationMember requireOwner(AppUser caller, String denied) {
        OrganizationMember membership = organization(caller.getId());
        TeamMember teamMember = teamMembership(caller.getId());
        if (membership == null || teamMember == null || !"OWNER".equals(teamMember.getMemberRole())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, denied);
        }
        return membership;
    }

    private TeamMember requireManagerOrOwner(AppUser caller) {
        OrganizationMember membership = organization(caller.getId());
        TeamMember teamMember = teamMembership(caller.getId());
        if (membership == null || teamMember == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        String role = teamMember.getMemberRole();
        if (!"OWNER".equals(role) && !"MANAGER".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
        return teamMember;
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

    private AccountResponse toResponse(AppUser user, TeamMember member, Branch branch) {
        AccountResponse response = new AccountResponse();
        response.setUserId(user.getId());
        response.setEmail(user.getEmail());
        response.setFullName(user.getFullName());
        response.setRole(member.getMemberRole());
        response.setEnabled(user.getEnabled());
        response.setBranchId(branch.getId());
        response.setTeamId(member.getTeamId());
        return response;
    }

    private ActivityResponse toActivity(ActivityEvent event) {
        ActivityResponse response = new ActivityResponse();
        response.setId(event.getId());
        response.setOccurredAt(event.getOccurredAt());
        response.setOrganizationId(event.getOrganizationId());
        response.setBranchId(event.getBranchId());
        response.setActorUserId(event.getActorUserId());
        response.setTeamRole(event.getTeamRole());
        response.setAction(event.getAction());
        response.setTargetType(event.getTargetType());
        response.setTargetId(event.getTargetId());
        response.setDetail(event.getDetail());
        return response;
    }
}
