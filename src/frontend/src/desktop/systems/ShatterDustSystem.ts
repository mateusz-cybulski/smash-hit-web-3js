import ShatterDust from '@desktop/components/ShatterDust';
import ThreeMesh from '@desktop/components/ThreeMesh';
import type Entity from '@desktop/core/Entity';
import System from '@desktop/core/System';
import autoBind from 'auto-bind';
import type * as THREE from 'three';

/** Moves ShatterDust particles (drag, gravity) and redraws them as fading streaks. */
class ShatterDustSystem extends System {
  init(): void {
    autoBind(this);
  }

  update(time: number): void {
    this.query(ShatterDust, ThreeMesh).forEach(entity => this.updateDust(entity, time));
  }

  onEntityRemoved(entity: Entity): void {
    const lines = entity.get(ShatterDust) && entity.get(ThreeMesh)?.mesh;
    if (!lines) return;

    lines.geometry.dispose();
    (lines.material as THREE.Material).dispose();
  }

  private updateDust(entity: Entity, time: number) {
    const dust = entity.get(ShatterDust)!;
    const lines = entity.get(ThreeMesh)!.mesh;
    const delta = dust.lastUpdate ? Math.min((time - dust.lastUpdate) / 1000, 0.1) : 0;
    dust.lastUpdate = time;

    const slowdown = Math.exp(-dust.drag * delta);
    const fall = this.world.camera.up.clone().multiplyScalar(-dust.gravity * delta);
    const position = lines.geometry.attributes.position as THREE.BufferAttribute;
    const color = lines.geometry.attributes.color as THREE.BufferAttribute;
    const { positions, velocities } = dust;

    for (let particle = 0; particle < dust.count; particle++) {
      const vector = particle * 3;
      const head = particle * 6;
      const age = (time - dust.releaseAt[particle]) / 1000;

      if (age < 0) {
        color.array.fill(0, head, head + 6);
        continue;
      }

      velocities[vector] += fall.x;
      velocities[vector + 1] += fall.y;
      velocities[vector + 2] += fall.z;
      for (let axis = 0; axis < 3; axis++) {
        velocities[vector + axis] *= slowdown;
        positions[vector + axis] += velocities[vector + axis] * delta;
      }

      const speed = Math.hypot(velocities[vector], velocities[vector + 1], velocities[vector + 2]);
      const length = Math.max(speed * dust.streak, dust.minimumLength);
      const scale = speed > 0 ? length / speed : 0;
      // A streak spreads the same light over its length; fade in fast, out over the lifetime.
      const fade = Math.min(age / 0.05, 1) * Math.max(1 - age / dust.lifetime, 0) ** 2;
      const light = dust.brightness[particle] * fade * Math.sqrt(dust.minimumLength / length);

      for (let axis = 0; axis < 3; axis++) {
        position.array[head + axis] = positions[vector + axis];
        position.array[head + 3 + axis] = positions[vector + axis] - velocities[vector + axis] * scale;
        color.array[head + axis] = dust.colors[vector + axis] * light;
        color.array[head + 3 + axis] = dust.colors[vector + axis] * light * 0.15;
      }
    }

    position.needsUpdate = true;
    color.needsUpdate = true;
  }
}

export default ShatterDustSystem;
