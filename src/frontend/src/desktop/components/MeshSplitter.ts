import { Vector3 } from 'three';

import type Entity from '../core/Entity';

/**
 * Breaks the entity's mesh into glass pieces when `shouldSplit` is set (MeshSplitterSystem).
 * Speeds are in object sizes per second (size = half the bounding box diagonal), so a small and
 * a large object break the same way.
 */
class MeshSplitter {
  /** World-space hit point; it is projected onto the mesh's surface. */
  center = new Vector3(0, 0, 0);
  /** Pieces the fracture aims for (3D Voronoi cells, small near the hit, large far from it). */
  amount = 48;
  /** How fast the crack runs from the hit: farther pieces break off later. */
  crackSpeed = 6;
  /** Outward speed of the pieces right after they break off; drag then slows them to a drift. */
  burst = 1.1;
  /** Swirl around the hit's axis, relative to `burst`. */
  vortex = 0.34;
  /** Push along the hit, relative to `burst`. */
  forward = 0.35;
  /** Spin of the pieces (radians per second, more for small ones). */
  spin = 1.2;
  /** Slows the burst down to a drift (per second): higher = shorter burst. */
  drag = 1.6;
  /** Gravity on the pieces (1 = normal). */
  gravity = 2;
  /** Velocity of what hit the object (world space; MeshSplitterOnCollisionSystem sets it). */
  hitVelocity = new Vector3();
  /** Share of the hitter's velocity given to the pieces in its path. */
  push = 0.7;
  /** Radius of the hitter's path through the object, relative to the object's size. */
  pushRadius = 0.25;
  /** Seconds a piece drifts after breaking off before it speeds away. */
  exitDelay = 0.9;
  /** How hard pieces speed away after `exitDelay` (sizes per second squared); 0 = they stay. */
  exitAcceleration = 1.4;
  /** Glass dust and spark streaks flying out with the pieces; 0 = none. */
  dust = 1500;
  /** Same seed, same fracture: set it to make every client break the object the same way. */
  seed = Math.floor(Math.random() * 2 ** 31);

  isSplitScheduled = false;
  shouldSplit = false;
  isSplitted = false;

  debris: Entity[] = [];
}

export default MeshSplitter;
