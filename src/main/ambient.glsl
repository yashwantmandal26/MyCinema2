//!HOOK MAIN
//!BIND HOOKED
//!SAVE AMBIENT_SAMPLE
//!WIDTH 128
//!HEIGHT 96
//!COMPONENTS 3
//!DESC Ambient frame prefilter

vec4 hook() {
    // Prefilter fine details before blurring the reflected edge.
    vec3 color = vec3(0.0);
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 offset = vec2(float(x), float(y)) / 192.0;
            color += HOOKED_tex(clamp(HOOKED_pos + offset, 0.0, 1.0)).rgb;
        }
    }
    return vec4(color / 9.0, 1.0);
}

//!HOOK MAIN
//!BIND AMBIENT_SAMPLE
//!BIND HOOKED
//!SAVE AMBIENT_HORIZONTAL
//!WIDTH 128
//!HEIGHT 96
//!COMPONENTS 3
//!DESC Ambient horizontal blur

vec4 hook() {
    const float weights[5] = float[5](12.0, 10.0, 7.0, 4.0, 1.0);
    vec3 color = vec3(0.0);
    for (int i = -4; i <= 4; i++) {
        vec2 uv = clamp(HOOKED_pos + vec2(float(i) * 0.009, 0.0), 0.0, 1.0);
        color += weights[abs(i)] * AMBIENT_SAMPLE_tex(uv).rgb;
    }
    return vec4(color / 56.0, 1.0);
}

//!HOOK MAIN
//!BIND AMBIENT_HORIZONTAL
//!BIND HOOKED
//!SAVE AMBIENT_BLUR
//!WIDTH 128
//!HEIGHT 96
//!COMPONENTS 3
//!DESC Ambient vertical blur

vec4 hook() {
    const float weights[5] = float[5](12.0, 10.0, 7.0, 4.0, 1.0);
    vec3 color = vec3(0.0);
    for (int i = -4; i <= 4; i++) {
        vec2 uv = clamp(HOOKED_pos + vec2(0.0, float(i) * 0.004), 0.0, 1.0);
        color += weights[abs(i)] * AMBIENT_HORIZONTAL_tex(uv).rgb;
    }
    return vec4(color / 56.0, 1.0);
}

//!HOOK MAIN
//!BIND HOOKED
//!BIND AMBIENT_BLUR
//!WIDTH OUTPUT.w
//!HEIGHT OUTPUT.h
//!DESC Ambient composition

vec4 hook() {
    // Fit the picture using its frame size so dark scenes cannot move the edges.
    float aspect = (HOOKED_size.x / HOOKED_size.y) / (target_size.x / target_size.y);
    float maxHeight = 1.0 - CAPTION_BAND;
    vec2 fit = vec2(min(1.0, aspect * maxHeight), min(maxHeight, 1.0 / aspect));
    if (ASPECT_MODE != 0)
        fit = vec2(1.0, maxHeight);

    float centerY = min(0.5, 1.0 - CAPTION_BAND - fit.y * 0.5);
    vec2 foreground = (HOOKED_pos - vec2(0.5, centerY)) / fit + 0.5;
    vec2 margin = max(abs(foreground - 0.5) - 0.5, 0.0);
    if (all(equal(margin, vec2(0.0)))) {
        if (ASPECT_MODE == 1) {
            float cover = aspect * maxHeight;
            foreground = (foreground - 0.5) / max(vec2(cover, 1.0 / cover), 1.0) + 0.5;
        }
        return HOOKED_tex(foreground);
    }

    if (AMBIENT_LEVEL == 0.0)
        return vec4(0.0, 0.0, 0.0, 1.0);

    // Reflect a narrow strip so the colors meet at the picture edge, even in wide bars.
    vec2 gap = vec2(
        (1.0 - fit.x) * 0.5,
        foreground.y < 0.0 ? centerY - fit.y * 0.5 : 1.0 - centerY - fit.y * 0.5
    );
    vec2 sourceGap = gap / fit;
    vec2 depth = margin * min(vec2(1.0), vec2(0.06) / max(sourceGap, vec2(0.0001)));
    vec2 samplePoint = clamp(foreground, 0.0, 1.0) - sign(foreground - 0.5) * depth;
    return vec4(AMBIENT_BLUR_tex(samplePoint).rgb * AMBIENT_LEVEL, 1.0);
}
