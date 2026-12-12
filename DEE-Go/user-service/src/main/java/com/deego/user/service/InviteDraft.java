package com.deego.user.service;

import com.deego.user.dto.InviteResponse;

public class InviteDraft {

    private final String token;
    private final InviteResponse response;

    public InviteDraft(String token, InviteResponse response) {
        this.token = token;
        this.response = response;
    }

    public String getToken() {
        return token;
    }

    public InviteResponse getResponse() {
        return response;
    }
}
