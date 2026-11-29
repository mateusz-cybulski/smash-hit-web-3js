import * as THREE from 'three';

/**
 * Glass dust and sparks of one shatter, drawn as short streaks along their velocity (see
 * ShatterDustSystem). Per-particle data is packed in flat arrays: 3 floats per vector.
 */
class ShatterDust {
  positions = new Float32Array();
  velocities = new Float32Array();
  /** ClockManager time (ms) when each particle breaks off with its piece. */
  releaseAt = new Float32Array();
  brightness = new Float32Array();
  colors = new Float32Array();
  /** How fast particles slow down (per second). */
  drag = 1.2;
  /** Gravity on the particles, in world units per second squared. */
  gravity = 0;
  /** Seconds a particle shines after it breaks off. */
  lifetime = 2.5;
  /** Streak length in seconds of travel; slow particles stay dots. */
  streak = 0.035;
  /** Smallest streak length, in world units. */
  minimumLength = 0.02;
  lastUpdate = 0;

  allocate(count: number): this {
    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.releaseAt = new Float32Array(count);
    this.brightness = new Float32Array(count);
    this.colors = new Float32Array(count * 3);
    return this;
  }

  get count() {
    return this.releaseAt.length;
  }

  /** Two vertices per particle (head and tail), additive so overlapping streaks glow. */
  createLines(): THREE.LineSegments {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 6), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.count * 6), 3));

    const material = new THREE.LineBasicMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
    });

    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    return lines;
  }
}

export default ShatterDust;
