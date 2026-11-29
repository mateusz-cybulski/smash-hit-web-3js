import Transform from '@desktop/components/Transform';
import PhysicsSystem from '@desktop/systems/PhysicsSystem';
import autoBind from 'auto-bind';

import Collider from '../../components/Collider';
import MeshSplitter from '../../components/MeshSplitter';
import Entity from '../../core/Entity';
import System from '../../core/System';

/**
 * Toggles mesh splitting on collided MeshSplitter. The hitting body's position becomes the hit
 * point and its velocity the hit's direction and push (see MeshSplitter.hitVelocity).
 */
export default class MeshSplitterOnCollisionSystem extends System {
  init(): void {
    autoBind(this);
  }

  update(): void {
    this.query(Collider, MeshSplitter).forEach(this.splitOnCollision);
  }

  private splitOnCollision(entity: Entity) {
    const collider = entity.get(Collider);
    if (!collider || collider.collisions.length === 0) return;

    const meshSplitter = entity.get(MeshSplitter);
    if (!meshSplitter || meshSplitter.shouldSplit) return;

    const [collision] = collider.collisions;
    const otherHandle = collision.handles.find(handle => handle !== collider.handle);
    const other = this.query(Collider).find(candidate => candidate.get(Collider)?.handle === otherHandle);
    const physics = this.world.systems.find(system => system instanceof PhysicsSystem);

    meshSplitter.center.copy(other?.get(Transform)?.position ?? collision.position);
    if (other && physics) meshSplitter.hitVelocity.copy(physics.getVelocity(other));
    meshSplitter.shouldSplit = true;
  }

  onEntityRemoved(_entity:Entity): void {}
}
