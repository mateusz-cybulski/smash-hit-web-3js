import { Vector3 } from 'three';

/** A broken-off piece: it stays in place until `releaseAt`, then gets a rigid body. */
class Debrie {
  /** ClockManager time (ms) when the crack reaches the piece and it starts to move. */
  releaseAt = 0;
  /** Initial velocity given to the piece's rigid body when it is created. */
  linearVelocity = new Vector3();
  angularVelocity = new Vector3();
  linearDamping = 0;
  angularDamping = 0;
  gravityScale = 3;
  /** ClockManager time (ms) when the piece starts to speed away; Infinity = never. */
  exitAt = Infinity;
  /** World-space acceleration from `exitAt` on, with `exitDamping` replacing the damping. */
  exitAcceleration = new Vector3();
  exitDamping = 0;
  hasExited = false;
}

export default Debrie;
