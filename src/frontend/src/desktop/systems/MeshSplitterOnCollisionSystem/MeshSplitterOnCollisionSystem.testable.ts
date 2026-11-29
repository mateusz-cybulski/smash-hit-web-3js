import MeshSplitter from '@desktop/components/MeshSplitter';
import ThreeMesh from '@desktop/components/ThreeMesh';
import Transform from '@desktop/components/Transform';
import type Entity from '@desktop/core/Entity';
import GlassMaterial from '@desktop/materials/GlassMaterial/GlassMaterial';
import TestableScene from '@testable/TestableScene';
import { GUI } from 'dat.gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/Addons.js';

import GlobalUniformsMaterialsSystem from '../GlobalUniformsMaterialsSystem/GlobalUniformsMaterialsSystem';
import MeshSplitterSystem from '../MeshSplitterSystem/MeshSplitterSystem';
import PhysicsDebrisSystem from '../PhysicsDebrisSystem/PhysicsDebrisSystem';
import PhysicsSystem from '../PhysicsSystem';
import RenderSystem from '../RenderSystem';
import ShatterDustSystem from '../ShatterDustSystem';
import MeshSplitterOnCollisionSystem from './MeshSplitterOnCollisionSystem';

/** Click the glass to shoot a ball at it: the hit breaks it where the ball lands. */
export default class extends TestableScene {
  static path = '/systems/MeshSplitterOnCollisionSystem';

  private physicsSystem!: PhysicsSystem;
  private material = new GlassMaterial();
  private currentEntity?: Entity;
  private params = {
    amount: 150,
    ballSpeed: 50,
    dust: 1500,
  };

  init(): void {
    this.physicsSystem = new PhysicsSystem();
    this.world.addSystem(this.physicsSystem);
    this.world.addSystem(new MeshSplitterSystem());
    this.world.addSystem(new PhysicsDebrisSystem());
    this.world.addSystem(new ShatterDustSystem());
    this.world.addSystem(new RenderSystem(this));
    this.world.addSystem(new GlobalUniformsMaterialsSystem());
    this.world.addSystem(new MeshSplitterOnCollisionSystem());

    this.spawnBackdrop();
    this.createTestedEntity();
    this.createGUI();

    new OrbitControls(this.world.camera, this.canvas);
    this.world.camera.position.set(0, 0, 9);

    this.canvas.addEventListener('click', this.shootBall);
    this.update();
  }

  private update() {
    requestAnimationFrame(this.update);
    this.world.update();
  }

  /** A dark stage with a few coloured lights behind the glass, like the game's corridor. */
  private spawnBackdrop() {
    const lights: [x: number, y: number, color: string][] = [
      [-6, 3, '#f0a03e'], [5, -2, '#8cc6f2'], [1, 5, '#f294b2'], [-3, -4, '#7ed8a4'], [8, 4, '#be98f4'],
    ];

    for (const [x, y, color] of lights) {
      const threeMesh = new ThreeMesh();
      threeMesh.mesh = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), new THREE.MeshBasicMaterial({ color }));

      const transform = new Transform();
      transform.position.set(x, y, -10);

      this.world.createEntity().add(threeMesh).add(transform);
    }
  }

  private createTestedEntity() {
    const previous = this.currentEntity;
    if (previous) {
      previous.get(MeshSplitter)?.debris.forEach(piece => this.world.destroyEntity(piece));
      this.world.destroyEntity(previous);
    }

    const entity = this.spawnTotemEntity();
    if (!entity) return;

    const threeMesh = entity.get(ThreeMesh)!;
    threeMesh.mesh.material = this.material;
    threeMesh.usesGlobalUniforms = true;
    entity.get(Transform)!.position.set(0, 0, 0);

    const meshSplitter = entity.get(MeshSplitter)!;
    meshSplitter.amount = this.params.amount;
    meshSplitter.dust = this.params.dust;

    this.currentEntity = entity;
  }

  private shootBall(event: MouseEvent) {
    const mouse = new THREE.Vector2(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.world.camera);

    const ballEntity = this.spawnBall();

    requestAnimationFrame(() => {
      const direction = raycaster.ray.direction.clone().multiplyScalar(this.params.ballSpeed);
      this.physicsSystem.setVelocity(ballEntity, direction);
    });
  }

  private createGUI() {
    const gui = new GUI();
    const reset = () => this.createTestedEntity();

    gui.add(this.params, 'amount', 2, 300, 1).name('Split Amount').onFinishChange(reset);
    gui.add(this.params, 'dust', 0, 6000, 100).name('Dust').onFinishChange(reset);
    gui.add(this.params, 'ballSpeed', 10, 100, 1).name('Ball Speed');
    gui.add({ reset }, 'reset').name('Reset Entity');
  }
}
