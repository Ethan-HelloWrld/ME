package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.user.domain.AppUser;
import com.deego.user.domain.Branch;
import com.deego.user.domain.OrganizationMember;
import com.deego.user.domain.Team;
import com.deego.user.domain.TeamMember;
import com.deego.user.dto.AccountResponse;
import com.deego.user.dto.BranchResponse;
import com.deego.user.mapper.AppUserMapper;
import com.deego.user.mapper.BranchMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mapper.OrganizationMemberMapper;
import com.deego.user.mapper.TeamMapper;
import com.deego.user.mapper.TeamMemberMapper;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountService {

    private final AuthService authService;
    private final BranchService branchService;
    private final AppUserMapper userMapper;
    private final BranchMapper branchMapper;
    private final OrganizationMapper organizationMapper;
    private final OrganizationMemberMapper memberMapper;
    private final TeamMapper teamMapper;
    private final TeamMemberMapper teamMemberMapper;

    public AccountService(AuthService authService,
            BranchService branchService,
            AppUserMapper userMapper,
            BranchMapper branchMapper,
            OrganizationMapper organizationMapper,
            OrganizationMemberMapper memberMapper,
            TeamMapper teamMapper,
            TeamMemberMapper teamMemberMapper) {
        this.authService = authService;
        this.branchService = branchService;
        this.userMapper = userMapper;
        this.branchMapper = branchMapper;
        this.organizationMapper = organizationMapper;
        this.memberMapper = memberMapper;
        this.teamMapper = teamMapper;
        this.teamMemberMapper = teamMemberMapper;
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
        return toResponse(target, targetMember, branch);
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
}
