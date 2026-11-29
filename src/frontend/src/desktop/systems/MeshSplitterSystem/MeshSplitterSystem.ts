import Audible from '@desktop/components/Audible';
import Debrie from '@desktop/components/Debrie';
import MeshSplitter from '@desktop/components/MeshSplitter';
import OwnedBy from '@desktop/components/OwnedBy';
import ShatterDust from '@desktop/components/ShatterDust';
import Temporary from '@desktop/components/Temporary';
import ThreeMesh from '@desktop/components/ThreeMesh';
import Transform from '@desktop/components/Transform';
import type Entity from '@desktop/core/Entity';
import System from '@desktop/core/System';
import ClockManager from '@desktop/singletons/ClockManager';
import type { ShardMesh } from '@desktop/utils/fracture/shardMesh';
import { createRandom } from '@desktop/utils/fracture/vector';
import type { FractureRequest, FractureResponse, FractureWorkerShape } from '@desktop/workers/fractureWorker';
import FractureWorker from '@desktop/workers/fractureWorker?worker';
import autoBind from 'auto-bind';
import * as THREE from 'three';

interface PendingSplit {
  entity: Entity;
  /** Pose of the mesh when it was hit; the fracture is computed in its (scaled) local space. */
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

interface Launch {
  shard: ShardMesh;
  /** World position of the piece and its velocity when it breaks off. */
  center: THREE.Vector3;
  velocity: THREE.Vector3;
  releaseAt: number;
}

/** Colour mixed into the dust and sparks (the glass's glow). */
const GLASS_SPARK = '#f4f4ff';

/** Seconds between the hit and the first piece breaking off (the glass cracks first). */
const CRACK_DELAY = 0.12;

/**
 * Breaks a MeshSplitter's mesh into 3D Voronoi pieces in a Web Worker (see utils/fracture) and
 * replaces the entity with Debrie entities flying out from the hit.
 */
class MeshSplitterSystem extends System {
  private worker = new FractureWorker();
  private pending = new Map<number, PendingSplit>();
  private nextId = 0;

  init(): void {
    autoBind(this);
    this.worker.onmessage = this.onFracture;
    this.worker.onerror = event => console.error('[MeshSplitterSystem] Fracture worker failed:', event.message);
  }

  update(): void {
    this.query(MeshSplitter, ThreeMesh).forEach(this.scheduleSplit);
  }

  onEntityRemoved(_entity: Entity): void {}

  private scheduleSplit(entity: Entity) {
    const meshSplitter = entity.get(MeshSplitter)!;
    if (!meshSplitter.shouldSplit || meshSplitter.isSplitScheduled) return;
    meshSplitter.isSplitScheduled = true;

    const { mesh } = entity.get(ThreeMesh)!;
    mesh.updateMatrixWorld(true);

    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    mesh.matrixWorld.decompose(position, quaternion, scale);

    // Scale is baked into the fracture's coordinates, so the pieces themselves are unscaled.
    const hit = mesh.worldToLocal(meshSplitter.center.clone()).multiply(scale);
    const hitVelocity = this.toLocal(meshSplitter.hitVelocity, quaternion);
    const id = this.nextId++;
    const request: FractureRequest = {
      direction: hitVelocity.lengthSq() > 0 ? hitVelocity.toArray() : undefined,
      hit: hit.toArray(),
      id,
      pieces: meshSplitter.amount,
      seed: meshSplitter.seed,
      shape: this.getShape(mesh.geometry, scale),
    };

    this.pending.set(id, { entity, position, quaternion });
    this.worker.postMessage(request);

    const audio = entity.get(Audible);
    if (audio) audio.shouldPlay = true;
  }

  private getShape(geometry: THREE.BufferGeometry, scale: THREE.Vector3): FractureWorkerShape {
    const isUniform = Math.abs(scale.x - scale.y) < 1e-6 && Math.abs(scale.x - scale.z) < 1e-6;

    if (geometry instanceof THREE.SphereGeometry && isUniform) {
      return { center: [0, 0, 0], kind: 'sphere', radius: geometry.parameters.radius * scale.x };
    }

    const points = new Float32Array(geometry.attributes.position.array);
    for (let index = 0; index < points.length; index += 3) {
      points[index] *= scale.x;
      points[index + 1] *= scale.y;
      points[index + 2] *= scale.z;
    }

    return { kind: 'hull', points };
  }

  private onFracture(event: MessageEvent<FractureResponse>) {
    const split = this.pending.get(event.data.id);
    this.pending.delete(event.data.id);
    if (!split || !this.world.entities.includes(split.entity)) return;

    const { entity, position, quaternion } = split;
    const meshSplitter = entity.get(MeshSplitter)!;
    const reference = entity.get(ThreeMesh)!;
    const now = ClockManager.instance.currentTime;
    const material = this.getDebrisMaterial(reference.mesh.material as THREE.Material, event.data.size, now);
    const random = createRandom(meshSplitter.seed + 1);
    const toWorld = (vector: THREE.Vector3) => vector.applyQuaternion(quaternion);
    const hitVelocity = this.toLocal(meshSplitter.hitVelocity, quaternion);
    const launches: Launch[] = [];

    for (const shard of event.data.shards) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(shard.position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(shard.normal, 3));
      geometry.setAttribute('aEdge', new THREE.BufferAttribute(shard.edge, 1));
      geometry.setAttribute('aCrack', new THREE.BufferAttribute(shard.crack, 1));
      geometry.setAttribute('aInward', new THREE.BufferAttribute(shard.inward, 3));

      const pieceMesh = new ThreeMesh();
      pieceMesh.usesGlobalUniforms = reference.usesGlobalUniforms;
      pieceMesh.mesh = new THREE.Mesh(geometry, material);

      const center = new THREE.Vector3(...shard.center);
      const transform = new Transform();
      transform.position.copy(toWorld(center.clone())).add(position);
      transform.rotation.setFromQuaternion(quaternion);

      const debrie = new Debrie();
      const launchRelease = this.setLaunch(debrie, shard, event.data, meshSplitter, random);
      const pushedRelease = this.setPush(debrie, shard, event.data, meshSplitter, hitVelocity, random);
      const release = Math.min(launchRelease, pushedRelease);
      debrie.releaseAt = now + release * 1000;
      debrie.exitAt = debrie.releaseAt + meshSplitter.exitDelay * 1000 * THREE.MathUtils.lerp(0.8, 1.25, random());
      const releases = new Float32Array(shard.edge.length).fill(release);
      geometry.setAttribute('aRelease', new THREE.BufferAttribute(releases, 1));
      geometry.computeBoundingSphere();
      toWorld(debrie.linearVelocity);
      toWorld(debrie.angularVelocity);
      toWorld(debrie.exitAcceleration);
      launches.push({
        center: transform.position, releaseAt: debrie.releaseAt, shard, velocity: debrie.linearVelocity,
      });

      const pieceEntity = this.world.createEntity()
        .add(transform)
        .add(pieceMesh)
        .add(debrie)
        .add(new Temporary());

      const ownedBy = entity.get(OwnedBy);
      if (ownedBy) pieceEntity.add(ownedBy);

      meshSplitter.debris.push(pieceEntity);
    }

    if (meshSplitter.dust > 0) this.createDust(meshSplitter, launches, quaternion, event.data.size, random);

    meshSplitter.isSplitted = true;
    this.world.destroyEntity(entity);
  }

  /**
   * Glass dust and sparks: they start on the pieces' edges, mostly near the impact, break off
   * with their piece and fly faster than it; about a third are bright glints.
   */
  private createDust(
    meshSplitter: MeshSplitter,
    launches: Launch[],
    quaternion: THREE.Quaternion,
    size: number,
    random: () => number,
  ) {
    const dust = new ShatterDust().allocate(meshSplitter.dust);
    const weights = launches.map(({ shard }) => 1 / (shard.distance / size + 0.25) ** 1.2);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const point = new THREE.Vector3();
    const spray = new THREE.Vector3();
    const tone = new THREE.Color();
    const glow = new THREE.Color(GLASS_SPARK);

    dust.drag = meshSplitter.drag * 0.8;
    dust.gravity = meshSplitter.gravity * 9.81 * 0.5;
    dust.minimumLength = size * 0.006;

    for (let particle = 0; particle < dust.count; particle++) {
      let pick = random() * total;
      let index = 0;
      while (index < launches.length - 1 && (pick -= weights[index]) > 0) index++;

      const { center, releaseAt, shard, velocity } = launches[index];
      const vertex = Math.floor(random() * (shard.position.length / 3)) * 3;
      point.fromArray(shard.position, vertex).applyQuaternion(quaternion).add(center);
      spray.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize()
        .multiplyScalar(meshSplitter.burst * size * 0.6 * random());

      point.toArray(dust.positions, particle * 3);
      velocity.clone().multiplyScalar(THREE.MathUtils.lerp(1, 2.2, random())).add(spray)
        .toArray(dust.velocities, particle * 3);
      dust.releaseAt[particle] = releaseAt + random() * 120;

      const isGlint = random() < 0.32;
      dust.brightness[particle] = isGlint
        ? THREE.MathUtils.lerp(1.5, 4, random())
        : THREE.MathUtils.lerp(0.15, 0.6, random());
      tone.setRGB(1, 1, 1).lerp(glow, random() * 0.6).toArray(dust.colors, particle * 3);
    }

    const lines = new ThreeMesh();
    lines.mesh = dust.createLines();

    const temporary = new Temporary();
    temporary.lifespan = (CRACK_DELAY + 1 / meshSplitter.crackSpeed + dust.lifetime) * 1000 + 500;

    this.world.createEntity()
      .add(new Transform())
      .add(lines)
      .add(dust)
      .add(temporary);
  }

  /**
   * The crack runs from the impact, so pieces break off one after another (returns the delay in
   * seconds). Each bursts out from the impact, swirls around the hit's axis and is pushed along
   * the hit, the nearest and smallest fastest; drag then slows the burst to a slow drift.
   */
  /**
   * Pieces in the hitter's path are carried along with it: they get a share of its velocity,
   * keep it longer (less drag) and break off as soon as it reaches them. Returns that moment in
   * seconds, or Infinity for pieces off the path.
   */
  private setPush(
    debrie: Debrie,
    shard: ShardMesh,
    fracture: FractureResponse,
    meshSplitter: MeshSplitter,
    hitVelocity: THREE.Vector3,
    random: () => number,
  ): number {
    const hitSpeed = hitVelocity.length();
    if (hitSpeed === 0 || meshSplitter.push === 0) return Infinity;

    const path = hitVelocity.clone().divideScalar(hitSpeed);
    const fromImpact = new THREE.Vector3(...shard.center).sub(new THREE.Vector3(...fracture.impact));
    const along = fromImpact.dot(path);
    const across = fromImpact.addScaledVector(path, -along).length();
    const radius = meshSplitter.pushRadius * fracture.size;
    const inPath = along > -radius ? Math.exp(-((across / radius) ** 2)) : 0;
    if (inPath < 0.05) return Infinity;

    const share = meshSplitter.push * inPath * THREE.MathUtils.lerp(0.7, 1.1, random());
    debrie.linearVelocity.addScaledVector(hitVelocity, share);
    debrie.angularVelocity.multiplyScalar(1 + inPath * 2);
    debrie.linearDamping *= 1 - inPath * 0.85;

    return Math.max(along, 0) / hitSpeed;
  }

  private toLocal(vector: THREE.Vector3, quaternion: THREE.Quaternion): THREE.Vector3 {
    return vector.clone().applyQuaternion(quaternion.clone().invert());
  }

  private setLaunch(
    debrie: Debrie,
    shard: ShardMesh,
    fracture: FractureResponse,
    meshSplitter: MeshSplitter,
    random: () => number,
  ): number {
    const { size } = fracture;
    const jitter = () => new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5);
    const inward = new THREE.Vector3(...fracture.inward);
    const smallness = THREE.MathUtils.clamp((size * 0.15 / Math.max(Math.cbrt(shard.volume), 1e-6)) ** 0.3, 0.5, 2);
    const nearness = 0.4 + 0.45 * Math.exp(-shard.distance / (size * 0.4));

    const outward = new THREE.Vector3(...shard.center).sub(new THREE.Vector3(...fracture.impact))
      .add(jitter().multiplyScalar(size * 0.5))
      .normalize();
    const swirl = new THREE.Vector3().crossVectors(inward, outward).normalize();
    const speed = meshSplitter.burst * size * nearness * smallness * THREE.MathUtils.lerp(0.6, 1.35, random());

    debrie.linearVelocity.copy(outward)
      .addScaledVector(swirl, meshSplitter.vortex)
      .addScaledVector(inward, meshSplitter.forward * THREE.MathUtils.lerp(-0.25, 1, random()))
      .multiplyScalar(speed);
    debrie.angularVelocity.copy(jitter().normalize())
      .multiplyScalar(meshSplitter.spin * smallness * THREE.MathUtils.lerp(0.35, 1.4, random()));
    debrie.linearDamping = meshSplitter.drag;
    debrie.angularDamping = meshSplitter.drag * 0.5;
    debrie.gravityScale = meshSplitter.gravity;

    // Later the piece speeds away: outward, a little around the axis and up or down.
    debrie.exitAcceleration.copy(outward)
      .addScaledVector(swirl, 0.35)
      .addScaledVector(inward, THREE.MathUtils.lerp(-0.2, 0.5, random()))
      .normalize()
      .multiplyScalar(meshSplitter.exitAcceleration * size * smallness ** 0.66);
    debrie.exitAcceleration.multiplyScalar(THREE.MathUtils.lerp(0.65, 1.35, random()));
    debrie.exitDamping = meshSplitter.drag * 0.1;

    return CRACK_DELAY + shard.distance / (meshSplitter.crackSpeed * size);
  }

  /** One material for all pieces of a split; a glass material also draws the crack lines. */
  private getDebrisMaterial(source: THREE.Material, size: number, splitTime: number): THREE.Material {
    // THREE.UniformsUtils: Textures of render targets cannot be cloned - this is expected behavior
    const savedWarn = console.warn;
    console.warn = () => {};
    const material = source.clone();
    console.warn = savedWarn;

    if (material instanceof THREE.ShaderMaterial && material.uniforms.uCrackLines) {
      material.uniforms.uCrackLines.value = 1;
      material.uniforms.uBevelWidth.value = size * 0.0045;
      material.uniforms.uSplitTime.value = splitTime;
    }

    return material;
  }
}

export default MeshSplitterSystem;
