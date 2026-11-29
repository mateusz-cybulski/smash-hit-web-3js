import GlobalUniformsManager from '@desktop/singletons/GlobalUniformsManager';
import * as THREE from 'three';

import fragmentShader from './GlassMaterial.frag';
import vertexShader from './GlassMaterial.vert';

/** Neutral "pearl" whites for the glass's reflections, rim and crack glow. */
const GLASS_PALETTE = {
  glow: '#f4f4ff',
  key: '#e8ecff',
  light: '#d8d8e2',
};

class GlassMaterial extends THREE.ShaderMaterial {
  vertexShader = vertexShader;
  fragmentShader = fragmentShader;
  uniforms = {
    ...GlobalUniformsManager.instance.uniforms,
    uIndexesOfRefractionRGB: { value: new THREE.Vector3(0.53808, 0.55556, 0.58241) },
    uIndexesOfRefractionCYV: { value: new THREE.Vector3(0.53808, 0.55556, 0.58241) },
    uRefractionPower: { value: 0.05 },
    uChromaticAberration: { value: 1.0015 },
    uSaturation: { value: 1.02 },
    // Key light in view space (x right, y up, z towards the viewer): above-left of the camera.
    uKeyDirection: { value: new THREE.Vector3(-0.31, 0.12, 0.94).normalize() },
    uKeyColor: { value: new THREE.Color(GLASS_PALETTE.key) },
    uLightColor: { value: new THREE.Color(GLASS_PALETTE.light) },
    uGlowColor: { value: new THREE.Color(GLASS_PALETTE.glow) },
    uEnvironmentIntensity: { value: 0.45 },
    uEnvironmentTint: { value: 0.45 },
    uFresnel: { value: 0.35 },
    // Debris only: MeshSplitterSystem turns the crack lines on for the pieces' material.
    uCrackLines: { value: 0 },
    uBevelWidth: { value: 0.05 },
    uSplitTime: { value: 0 },
    uSeamDuration: { value: 1.2 },
  };
}

export default GlassMaterial;