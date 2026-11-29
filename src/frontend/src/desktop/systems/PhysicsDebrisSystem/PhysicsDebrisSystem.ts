import Collider, { COLLISION_GROUPS } from '@desktop/components/Collider';
import Debrie from '@desktop/components/Debrie';
import RigidBody from '@desktop/components/RigidBody';
import ThreeMesh from '@desktop/components/ThreeMesh';
import Entity from '@desktop/core/Entity';
import System from '@desktop/core/System';
import ClockManager from '@desktop/singletons/ClockManager';
import PhysicsSystem from '@desktop/systems/PhysicsSystem';
import type { ConvexHullResponse } from '@desktop/workers/convexHullWorker';
import ConvexHullWorker from '@desktop/workers/convexHullWorker?worker';
import RAPIER from '@dimforge/rapier3d';
import autoBind from 'auto-bind';

export default class PhysicsDebrisSystem extends System {
  private worker = new ConvexHullWorker();
  private pendingEntities = new Map<number, Entity>();
  private nextId = 0;

  init(): void {
    autoBind(this);
    this.worker.onmessage = (e: MessageEvent<ConvexHullResponse>) => {
      const { id, hullVertices } = e.data;
      const entity = this.pendingEntities.get(id);
      this.pendingEntities.delete(id);

      if (!entity || !this.world.entities.includes(entity)) return;

      const hull = RAPIER.ColliderDesc.convexHull(hullVertices);
      if (!hull) return;

      const debrie = entity.get(Debrie)!;
      const { angularVelocity, linearVelocity } = debrie;
      const rigidBody = new RigidBody();
      rigidBody.desc = RAPIER.RigidBodyDesc.dynamic()
        .setLinvel(linearVelocity.x, linearVelocity.y, linearVelocity.z)
        .setAngvel(angularVelocity)
        .setLinearDamping(debrie.linearDamping)
        .setAngularDamping(debrie.angularDamping);
      rigidBody.gravityScale = debrie.gravityScale;

      const collider = new Collider();
      collider.desc = hull.setCollisionGroups(COLLISION_GROUPS.debris);

      entity.add(rigidBody).add(collider);
    };
  }

  update(): void {
    this.query(Debrie).forEach(entity => {
      this.queueDebrisPhysics(entity);
      this.exit(entity);
    });
  }

  /** After drifting a while, a piece speeds away (Debrie.exitAt). */
  private exit(entity: Entity) {
    const debrie = entity.get(Debrie)!;
    if (debrie.hasExited || !entity.has(RigidBody) || ClockManager.instance.currentTime < debrie.exitAt) return;

    const physics = this.world.systems.find(system => system instanceof PhysicsSystem);
    if (!physics) return;

    physics.accelerate(entity, debrie.exitAcceleration, debrie.exitDamping);
    debrie.hasExited = true;
  }

  onEntityRemoved(_entity: Entity): void {}

  private queueDebrisPhysics(entity: Entity) {
    if (entity.has(RigidBody)) return;
    if (ClockManager.instance.currentTime < entity.get(Debrie)!.releaseAt) return;
    if ([...this.pendingEntities.values()].includes(entity)) return;

    const mesh = entity.get(ThreeMesh)?.mesh;
    if (!mesh) return;

    const id = this.nextId++;
    this.pendingEntities.set(id, entity);

    const vertices = mesh.geometry.attributes.position.array as Float32Array;
    if (vertices.length < 12) return; // Need at least 4 points (12 floats) for convex hull

    const verticesCopy = new Float32Array(vertices);

    this.worker.postMessage(
      { id, vertices: verticesCopy },
      { transfer: [verticesCopy.buffer] }
    );
  }
}
