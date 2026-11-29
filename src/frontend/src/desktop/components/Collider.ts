import type RAPIER from '@dimforge/rapier3d';
import type * as THREE from 'three';

export interface CollisionEvent {
  handles: number[];
  position: THREE.Vector3;
}

/**
 * Rapier collision groups, `(membership << 16) | filter`: two colliders interact only when each
 * one's membership is in the other's filter. The ball flies through debris without touching it.
 */
const GROUP = { ball: 0b10, debris: 0b100 } as const;
const ALL = 0xffff;

export const COLLISION_GROUPS = {
  ball: (GROUP.ball << 16) | ALL,
  debris: (GROUP.debris << 16) | (ALL & ~GROUP.ball),
} as const;

class Collider {
  handle!: number;
  desc!: RAPIER.ColliderDesc;
  isSensor = false;
  collisions: CollisionEvent[] = [];
  onCollision?: (event: CollisionEvent) => void;
}

export default Collider;