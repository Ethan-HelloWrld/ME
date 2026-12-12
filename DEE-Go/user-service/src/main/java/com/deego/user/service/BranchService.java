package com.deego.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.user.domain.Branch;
import com.deego.user.domain.Organization;
import com.deego.user.domain.Team;
import com.deego.user.domain.TeamMember;
import com.deego.user.dto.BranchResponse;
import com.deego.user.mapper.BranchMapper;
import com.deego.user.mapper.OrganizationMapper;
import com.deego.user.mapper.TeamMapper;
import com.deego.user.mapper.TeamMemberMapper;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BranchService {

    private final OrganizationMapper organizationMapper;
    private final BranchMapper branchMapper;
    private final TeamMapper teamMapper;
    private final TeamMemberMapper teamMemberMapper;

    public BranchService(OrganizationMapper organizationMapper,
            BranchMapper branchMapper,
            TeamMapper teamMapper,
            TeamMemberMapper teamMemberMapper) {
        this.organizationMapper = organizationMapper;
        this.branchMapper = branchMapper;
        this.teamMapper = teamMapper;
        this.teamMemberMapper = teamMemberMapper;
    }

    @Transactional
    public void openMainBranch(Long organizationId, Long ownerUserId) {
        LocalDateTime now = LocalDateTime.now();
        Branch branch = new Branch();
        branch.setOrganizationId(organizationId);
        branch.setName("Main");
        branch.setMainBranch(true);
        branch.setCreatedAt(now);
        branchMapper.insert(branch);

        Team team = new Team();
        team.setBranchId(branch.getId());
        team.setName("Main");
        team.setCreatedAt(now);
        teamMapper.insert(team);

        TeamMember member = new TeamMember();
        member.setTeamId(team.getId());
        member.setUserId(ownerUserId);
        member.setMemberRole("OWNER");
        teamMemberMapper.insert(member);
    }

    @Transactional
    public BranchResponse openBranch(Long organizationId, String name) {
        String branchName = name.trim();
        Long existing = branchMapper.selectCount(
                new LambdaQueryWrapper<Branch>()
                        .eq(Branch::getOrganizationId, organizationId)
                        .eq(Branch::getName, branchName));
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Branch name already used");
        }
        LocalDateTime now = LocalDateTime.now();
        Branch branch = new Branch();
        branch.setOrganizationId(organizationId);
        branch.setName(branchName);
        branch.setMainBranch(false);
        branch.setCreatedAt(now);
        branchMapper.insert(branch);

        Team team = new Team();
        team.setBranchId(branch.getId());
        team.setName(branchName);
        team.setCreatedAt(now);
        teamMapper.insert(team);
        return toResponse(branch);
    }

    public Long branchIdFor(Long userId) {
        TeamMember member = membership(userId);
        if (member == null) {
            return null;
        }
        Team team = teamMapper.selectById(member.getTeamId());
        return team == null ? null : team.getBranchId();
    }

    public Long teamIdFor(Long userId) {
        TeamMember member = membership(userId);
        return member == null ? null : member.getTeamId();
    }

    public String teamRoleFor(Long userId) {
        TeamMember member = membership(userId);
        return member == null ? null : member.getMemberRole();
    }

    public List<BranchResponse> list(Long organizationId) {
        Organization organization = organizationMapper.selectById(organizationId);
        if (organization == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown organization");
        }
        List<Branch> branches = branchMapper.selectList(
                new LambdaQueryWrapper<Branch>()
                        .eq(Branch::getOrganizationId, organizationId)
                        .orderByAsc(Branch::getId));
        List<BranchResponse> responses = new ArrayList<>();
        for (Branch branch : branches) {
            responses.add(toResponse(branch));
        }
        return responses;
    }

    private TeamMember membership(Long userId) {
        if (userId == null) {
            return null;
        }
        List<TeamMember> rows = teamMemberMapper.selectList(
                new LambdaQueryWrapper<TeamMember>()
                        .eq(TeamMember::getUserId, userId)
                        .orderByAsc(TeamMember::getId)
                        .last("LIMIT 1"));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private BranchResponse toResponse(Branch branch) {
        List<Team> teams = teamMapper.selectList(
                new LambdaQueryWrapper<Team>()
                        .eq(Team::getBranchId, branch.getId())
                        .orderByAsc(Team::getId)
                        .last("LIMIT 1"));
        Team team = teams.isEmpty() ? null : teams.get(0);
        BranchResponse response = new BranchResponse();
        response.setId(branch.getId());
        response.setOrganizationId(branch.getOrganizationId());
        response.setName(branch.getName());
        response.setMainBranch(branch.getMainBranch());
        response.setTeamId(team == null ? null : team.getId());
        response.setTeamName(team == null ? null : team.getName());
        return response;
    }
}
