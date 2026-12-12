package com.deego.user.controller;

import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.BranchResponse;
import com.deego.user.dto.ClaimInviteRequest;
import com.deego.user.dto.CreateBranchRequest;
import com.deego.user.dto.CreateInviteRequest;
import com.deego.user.dto.ForgotRequest;
import com.deego.user.dto.InviteResponse;
import com.deego.user.dto.LoginRequest;
import com.deego.user.dto.RefreshRequest;
import com.deego.user.dto.RegisterRequest;
import com.deego.user.dto.ResetRequest;
import com.deego.user.service.AuthService;
import com.deego.user.service.BranchService;
import com.deego.user.service.InviteDraft;
import com.deego.user.service.InviteService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;
    private final BranchService branchService;
    private final InviteService inviteService;

    public AuthController(AuthService authService, BranchService branchService, InviteService inviteService) {
        this.authService = authService;
        this.branchService = branchService;
        this.inviteService = inviteService;
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.getRefreshToken());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody RefreshRequest request) {
        authService.logout(request.getRefreshToken(), authorization);
    }

    @PostMapping("/forgot")
    public ResponseEntity<Void> forgot(@Valid @RequestBody ForgotRequest request) {
        String token = authService.prepareReset(request.getEmail());
        authService.sendResetMail(request.getEmail(), token);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset(@Valid @RequestBody ResetRequest request) {
        authService.reset(request.getToken(), request.getPassword());
    }

    @GetMapping("/organizations/{organizationId}/branches")
    public List<BranchResponse> branches(@PathVariable Long organizationId) {
        return branchService.list(organizationId);
    }

    @PostMapping("/branches")
    public InviteResponse createBranch(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody CreateBranchRequest request) {
        InviteDraft draft = inviteService.createBranch(authorization, request);
        inviteService.send(draft);
        return draft.getResponse();
    }

    @PostMapping("/invites")
    public InviteResponse invite(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody CreateInviteRequest request) {
        InviteDraft draft = inviteService.invite(authorization, request);
        inviteService.send(draft);
        return draft.getResponse();
    }

    @GetMapping("/branches/{branchId}/invites")
    public List<InviteResponse> invites(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long branchId) {
        return inviteService.list(authorization, branchId);
    }

    @PostMapping("/invites/claim")
    public AuthResponse claim(@Valid @RequestBody ClaimInviteRequest request) {
        AuthResponse response = inviteService.claim(request);
        inviteService.ensureCourier(response);
        return response;
    }

    @GetMapping("/sessions/{jti}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void session(@PathVariable String jti) {
        authService.requireLiveAccess(jti);
    }
}