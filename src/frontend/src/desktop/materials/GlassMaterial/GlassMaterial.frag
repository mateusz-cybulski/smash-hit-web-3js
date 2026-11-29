uniform float gTime;
uniform sampler2D gBackgroundSampler;
uniform vec2 gResolution;

uniform vec3 uIndexesOfRefractionRGB;
uniform vec3 uIndexesOfRefractionYCV;
uniform float uRefractionPower;
uniform float uChromaticAberration;
uniform float uSaturation;

// Reflections and light (studio "strips" environment and a key light, both fixed to the view).
uniform vec3 uKeyDirection;
uniform vec3 uKeyColor;
uniform vec3 uLightColor;
uniform vec3 uGlowColor;
uniform float uEnvironmentIntensity;
uniform float uEnvironmentTint;
uniform float uFresnel;

// Debris (MeshSplitterSystem): crack lines, lit bevels and the glowing seam of fresh cracks.
uniform float uCrackLines;
uniform float uBevelWidth;
uniform float uSplitTime;
uniform float uSeamDuration;

varying vec3 vEyeVector;
varying vec3 vWorldNormal;
varying vec3 vNormal;
varying vec3 vPosition;
varying vec3 vInward;
varying float vEdge;
varying float vCrack;
varying float vRelease;

#pragma glslify: saturate = require('../../shaders/saturate.glsl')

const int LOOP = 16;

float schlick(float cosine) {
    float complement = 1.0 - clamp(cosine, 0.0, 1.0);
    float squared = complement * complement;
    return 0.04 + 0.96 * squared * squared * complement;
}

// Soft boxes around the viewer: one overhead and two tall strips behind the camera's shoulders.
vec3 environment(vec3 worldDirection) {
    vec3 direction = (viewMatrix * vec4(worldDirection, 0.0)).xyz;
    float around = atan(direction.x, direction.z);
    float top = smoothstep(0.55, 0.8, direction.y);
    float left = exp(-pow((around + 0.95) * 5.0, 2.0)) * smoothstep(-0.35, 0.25, direction.y);
    float right = exp(-pow((around - 1.25) * 6.0, 2.0)) * smoothstep(-0.25, 0.35, direction.y);
    float brightness = top * 1.4 + left * 3.0 + right * 2.0;

    return mix(vec3(1.0), uKeyColor, uEnvironmentTint) * brightness * uEnvironmentIntensity;
}

vec3 rimColor() {
    return mix(uLightColor, uGlowColor, 0.55);
}

void main() {
    vec2 uv = gl_FragCoord.xy / gResolution;
    vec3 color = vec3(0.0);

    for (int i = 0; i < LOOP; i++) {
        float slide = float(i) / float(LOOP) * 0.1;

        vec3 refractionR = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.r);
        vec3 refractionG = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.g);
        vec3 refractionB = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.b);

        vec3 refractionY = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.r);
        vec3 refractionC = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.g);
        vec3 refractionV = refract(vEyeVector, vWorldNormal, uIndexesOfRefractionRGB.b);

        float r = texture2D(gBackgroundSampler, uv + refractionR.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).x * 0.5;

        float y = (texture2D(gBackgroundSampler, uv + refractionY.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).x * 2.0 +
                    texture2D(gBackgroundSampler, uv + refractionY.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).y * 2.0 -
                    texture2D(gBackgroundSampler, uv + refractionY.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).z) / 6.0;

        float g = texture2D(gBackgroundSampler, uv + refractionG.xy * (uRefractionPower + slide * 2.0) * uChromaticAberration).y * 0.5;

        float c = (texture2D(gBackgroundSampler, uv + refractionC.xy * (uRefractionPower + slide * 2.5) * uChromaticAberration).y * 2.0 +
                    texture2D(gBackgroundSampler, uv + refractionC.xy * (uRefractionPower + slide * 2.5) * uChromaticAberration).z * 2.0 -
                    texture2D(gBackgroundSampler, uv + refractionC.xy * (uRefractionPower + slide * 2.5) * uChromaticAberration).x) / 6.0;
            
        float b = texture2D(gBackgroundSampler, uv + refractionB.xy * (uRefractionPower + slide * 3.0) * uChromaticAberration).z * 0.5;

        float p = (texture2D(gBackgroundSampler, uv + refractionV.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).z * 2.0 +
                    texture2D(gBackgroundSampler, uv + refractionV.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).x * 2.0 -
                    texture2D(gBackgroundSampler, uv + refractionV.xy * (uRefractionPower + slide * 1.0) * uChromaticAberration).y) / 6.0;

        float R = r + (2.0*p + 2.0*y - c)/3.0;
        float G = g + (2.0*y + 2.0*c - p)/3.0;
        float B = b + (2.0*c + 2.0*p - y)/3.0;

        color.r += R;
        color.g += G;
        color.b += B;

        color = saturate(color, uSaturation);
    }

    color /= float(LOOP);

    vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 toEye = normalize(cameraPosition - vPosition);
    vec3 keyDirection = normalize((vec4(uKeyDirection, 0.0) * viewMatrix).xyz);
    float facing = abs(dot(normal, toEye));
    float single = schlick(facing);
    float reflectance = 2.0 * single / (1.0 + single);

    color = color * (1.0 - reflectance) + environment(reflect(-toEye, normal)) * reflectance;
    color += rimColor() * pow(1.0 - facing, 5.0) * uFresnel;

    if (uCrackLines > 0.5) {
        // Cracks show once the crack front reaches the piece; the line glows for a moment.
        float since = (gTime - uSplitTime) / 1000.0 - vRelease;
        float reveal = mix(1.0, smoothstep(-0.25, 0.05, since), vCrack);
        float fresh = vCrack * smoothstep(-0.05, 0.05, since) * (1.0 - smoothstep(0.1, uSeamDuration, since));

        // A one-pixel line on every polygon edge and a bevel band that catches the key light.
        float pixels = vEdge / max(fwidth(vEdge), 1e-6);
        float line = (1.0 - smoothstep(0.6, 2.0, pixels)) * reveal;
        float bevel = (1.0 - smoothstep(uBevelWidth * 0.4, uBevelWidth, vEdge)) * reveal;

        vec3 inward = length(vInward) > 0.0 ? normalize(vInward) : vec3(0.0);
        vec3 bevelNormal = normalize(normal * 0.5 - inward * 0.85);
        float bevelFacing = abs(dot(bevelNormal, toEye));
        float lit = pow(max(dot(bevelNormal, keyDirection), 0.0), 6.0);
        vec3 piping = uLightColor * 1.1 * lit * lit + uGlowColor * 1.4 * pow(lit, 3.0);
        vec3 edgeColor = color * 0.5 +
            environment(reflect(-toEye, bevelNormal)) * max(schlick(bevelFacing), 0.3) +
            rimColor() * (0.14 + 0.2 * pow(1.0 - bevelFacing, 2.0)) + piping;

        color = mix(color, edgeColor, clamp(max(line, bevel * 0.8), 0.0, 1.0) * 0.9);
        color += mix(uGlowColor, uLightColor, 0.4) * fresh * line * 0.7;
    }

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}