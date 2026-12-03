//!HOOK MAIN
//!BIND HOOKED
//!DESC MyCinema video enhancer

VIDEO_ENHANCEMENT_FUNCTIONS

vec4 hook() {
    vec4 center = HOOKED_tex(HOOKED_pos);
#if VIDEO_SHARPNESS
    vec3 neighbors = HOOKED_texOff(vec2(-1.0, 0.0)).rgb
                   + HOOKED_texOff(vec2(1.0, 0.0)).rgb
                   + HOOKED_texOff(vec2(0.0, -1.0)).rgb
                   + HOOKED_texOff(vec2(0.0, 1.0)).rgb;
    center.rgb += vec3(videoDetailDelta(center.rgb, neighbors * 0.25));
#endif
#if VIDEO_COLOR
    center.rgb = enhanceVideoColor(center.rgb);
#endif
    return vec4(clamp(center.rgb, 0.0, 1.0), center.a);
}
