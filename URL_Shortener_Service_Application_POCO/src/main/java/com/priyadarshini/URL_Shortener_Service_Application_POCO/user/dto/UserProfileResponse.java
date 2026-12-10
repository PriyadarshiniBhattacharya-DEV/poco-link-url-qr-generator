package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record UserProfileResponse(
        Long id,
        @JsonProperty("user_name") String userName,
        String email,
        String avatarURL,
        boolean hasAvatar
) {}
