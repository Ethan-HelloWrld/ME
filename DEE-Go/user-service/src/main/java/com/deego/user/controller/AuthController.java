package com.deego.user.controller;

import com.deego.user.dto.AccountResponse;
import com.deego.user.dto.ActivityResponse;
import com.deego.user.dto.RecordActivityRequest;
import com.deego.user.dto.AuthResponse;
import com.deego.user.dto.BranchResponse;
import com.deego.user.dto.ClaimInviteRequest;
import com.deego.user.dto.CreateBranchRequest;
import com.deego.user.dto.CreateInviteRequest;
import com.deego.user.dto.DeleteBranchRequest;
import com.deego.user.dto.MoveAccountRequest;
import com.deego.user.dto.ForgotRequest;
import com.deego.user.dto.InviteResponse;
import com.deego.user.dto.LoginRequest;
import com.deego.user.dto.RefreshRequest;
import com.deego.user.dto.RegisterRequest;
import com.deego.user.dto.ResendVerificationRequest;
import com.deego.user.dto.ResetRequest;
import com.deego.user.dto.VerifyEmailRequest;
import com.deego.user.security.TurnstileCheck;
import com.deego.user.service.AccountService;
import com.deego.user.service.ActivityService;
import com.deego.user.service.AuthService;
import com.deego.user.service.CourierPlacement;
import com.deego.user.service.InviteDraft;
import com.deego.user.service.InviteService;
import jakarta.validation.Valid;
import java.time.LocalDate;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;
    private final InviteService inviteService;
    private final AccountService accountService;
    private final ActivityService activityService;
    private final TurnstileCheck turnstileCheck;

    public AuthController(AuthService authService, InviteService inviteService, AccountService accountService,
            ActivityService activityService, TurnstileCheck turnstileCheck) {
        this.authService = authService;
        this.inviteService = inviteService;
        this.accountService = accountService;
        this.activityService = activityService;
        this.turnstileCheck = turnstileCheck;
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        turnstileCheck.check(request.getTurnstileToken());
        AuthResponse response = authService.register(request);
        String token = authService.prepareVerification(response.getUserId());
        authService.sendVerification(response.getEmail(), token);
        return response;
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

    @PostMapping("/verify")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verify(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request.getToken());
    }

    @PostMapping("/verify/resend")
    public ResponseEntity<Void> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        String token = authService.prepareVerificationForEmail(request.getEmail());
        authService.sendVerification(request.getEmail(), token);
        return ResponseEntity.ok().build();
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
    public List<BranchResponse> branches(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long organizationId) {
        return accountService.listBranches(authorization, organizationId);
    }

    @GetMapping("/branches/{branchId}/accounts")
    public List<AccountResponse> accounts(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long branchId) {
        return accountService.list(authorization, branchId);
    }

    @PostMapping("/accounts/{userId}/deactivate")
    public AccountResponse deactivate(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long userId) {
        return accountService.deactivate(authorization, userId);
    }

    @PostMapping("/accounts/{userId}/move")
    public AccountResponse move(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long userId,
            @Valid @RequestBody MoveAccountRequest request) {
        return accountService.move(authorization, userId, request);
    }

    @PostMapping("/branches/{branchId}/delete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBranch(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable Long branchId,
            @Valid @RequestBody DeleteBranchRequest request) {
        List<CourierPlacement> couriers = accountService.deleteBranch(authorization, branchId, request);
        accountService.syncCourierBranches(couriers);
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

    @PostMapping("/activity")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void recordActivity(@Valid @RequestBody RecordActivityRequest request) {
        activityService.record(request.getOrganizationId(), request.getBranchId(), request.getActorUserId(),
                request.getTeamRole(), request.getAction(), request.getTargetType(), request.getTargetId(),
                request.getDetail());
    }

    @GetMapping("/activity")
    public List<ActivityResponse> activity(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(required = false) LocalDate day,
            @RequestParam(required = false) Long branchId) {
        return accountService.listActivity(authorization, day, branchId);
    }

    @GetMapping("/sessions/{jti}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void session(@PathVariable String jti) {
        authService.requireLiveAccess(jti);
    }
}