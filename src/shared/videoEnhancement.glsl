const vec3 VIDEO_LUMA = vec3(0.2126, 0.7152, 0.0722);

float videoDetailDelta(vec3 center, vec3 neighborAverage) {
    float edge = dot(center - neighborAverage, VIDEO_LUMA);
    // Suppress small fluctuations before lifting visible detail.
    float detail = max(abs(edge) - 0.004, 0.0);
    return sign(edge) * min(detail * 0.34, 0.04);
}

vec3 enhanceVideoColor(vec3 color) {
    color = clamp(color, 0.0, 1.0);
    float luminance = dot(color, VIDEO_LUMA);
    vec3 chroma = color - luminance;
    float peak = max(chroma.r, max(chroma.g, chroma.b));
    float trough = min(chroma.r, min(chroma.g, chroma.b));
    float saturation = peak - trough;

    // Give muted colors more lift and ease off near gray, deep shadows, and highlights.
    float chromaWeight = smoothstep(0.012, 0.065, saturation)
        * (1.0 - 0.78 * smoothstep(0.18, 0.78, saturation));
    float toneWeight = smoothstep(0.025, 0.15, luminance)
        * (1.0 - smoothstep(0.80, 0.98, luminance));
    float gain = 1.0 + 0.39 * chromaWeight * toneWeight;
    float gamutLimit = min((1.0 - luminance) / max(peak, 0.0001),
                           luminance / max(-trough, 0.0001));

    return vec3(luminance) + chroma * max(1.0, min(gain, gamutLimit));
}
