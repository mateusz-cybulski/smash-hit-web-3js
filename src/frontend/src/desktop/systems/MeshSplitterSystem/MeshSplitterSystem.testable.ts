import MeshSplitter from '@desktop/components/MeshSplitter';
import ThreeMesh from '@desktop/components/ThreeMesh';
import Transform from '@desktop/components/Transform';
import type Entity from '@desktop/core/Entity';
import GlassMaterial from '@desktop/materials/GlassMaterial/GlassMaterial';
import TestableScene, { type GeometryType } from '@testable/TestableScene';
import { GUI } from 'dat.gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/Addons.js';

import GlobalUniformsMaterialsSystem from '../GlobalUniformsMaterialsSystem/GlobalUniformsMaterialsSystem';
import PhysicsDebrisSystem from '../PhysicsDebrisSystem/PhysicsDebrisSystem';
import PhysicsSystem from '../PhysicsSystem';
import RenderSystem from '../RenderSystem';
import ShatterDustSystem from '../ShatterDustSystem';
import MeshSplitterSystem from './MeshSplitterSystem';

const TUNABLE = [
  'amount', 'crackSpeed', 'burst', 'vortex', 'forward', 'spin', 'drag', 'gravity', 'exitDelay', 'exitAcceleration',
  'dust',
] as const;

type SplitterParams = Pick<MeshSplitter, typeof TUNABLE[number] | 'seed'>;

export default class extends TestableScene {
  static path = '/systems/MeshSplitterSystem';

  private material = new GlassMaterial();
  private currentEntity?: Entity;
  private params = { geometry: 'Sphere' as GeometryType, hitSpeed: 30, hitX: 0.3, hitY: 0.4 };
  private splitter: SplitterParams = {
    ...Object.fromEntries(TUNABLE.map(key => [key, new MeshSplitter()[key]])) as Omit<SplitterParams, 'seed'>,
    amount: 150,
    seed: 1,
  };

  init() {
    this.world.addSystem(new PhysicsSystem());
    this.world.addSystem(new MeshSplitterSystem());
    this.world.addSystem(new PhysicsDebrisSystem());
    this.world.addSystem(new ShatterDustSystem());
    this.world.addSystem(new RenderSystem(this));
    this.world.addSystem(new GlobalUniformsMaterialsSystem());
    this.spawnBackdrop();
    this.createTestedEntity();
    this.createGUI();

    new OrbitControls(this.world.camera, this.canvas);
    this.world.camera.position.set(0, 0, 9);
    this.animationLoop();
  }

  private animationLoop() {
    requestAnimationFrame(() => this.animationLoop());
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

    const threeMesh = new ThreeMesh();
    threeMesh.usesGlobalUniforms = true;
    threeMesh.mesh = new THREE.Mesh(this.getGeometry(this.params.geometry), this.material);

    const meshSplitter = Object.assign(new MeshSplitter(), this.splitter);
    // In front of the mesh: the hit is projected onto its surface.
    meshSplitter.center.set(this.params.hitX, this.params.hitY, 5);
    // As if a ball flew in from the camera.
    meshSplitter.hitVelocity.set(0, 0, -this.params.hitSpeed);

    this.currentEntity = this.world.createEntity()
      .add(threeMesh)
      .add(new Transform())
      .add(meshSplitter);
  }

  private createGUI() {
    const gui = new GUI();
    const reset = () => this.createTestedEntity();

    gui.add(this.params, 'geometry', ['Sphere', 'Box', 'Cylinder', 'Cone', 'Icosahedron'])
      .name('Geometry').onChange(reset);

    const splitter = gui.addFolder('MeshSplitter');
    splitter.add(this.splitter, 'amount', 2, 300, 1).name('Amount').onFinishChange(reset);
    splitter.add(this.splitter, 'crackSpeed', 0.5, 30, 0.5).name('Crack speed').onFinishChange(reset);
    splitter.add(this.splitter, 'burst', 0, 5, 0.05).name('Burst').onFinishChange(reset);
    splitter.add(this.splitter, 'vortex', 0, 2, 0.01).name('Vortex').onFinishChange(reset);
    splitter.add(this.splitter, 'forward', 0, 2, 0.01).name('Forward').onFinishChange(reset);
    splitter.add(this.splitter, 'spin', 0, 10, 0.1).name('Spin').onFinishChange(reset);
    splitter.add(this.splitter, 'drag', 0, 6, 0.1).name('Drag').onFinishChange(reset);
    splitter.add(this.splitter, 'gravity', 0, 3, 0.05).name('Gravity').onFinishChange(reset);
    splitter.add(this.splitter, 'exitDelay', 0, 5, 0.05).name('Exit delay').onFinishChange(reset);
    splitter.add(this.splitter, 'exitAcceleration', 0, 10, 0.1).name('Exit acceleration').onFinishChange(reset);
    splitter.add(this.splitter, 'dust', 0, 6000, 100).name('Dust').onFinishChange(reset);
    splitter.add(this.splitter, 'seed', 1, 1000, 1).name('Seed').onFinishChange(reset);
    splitter.add(this.params, 'hitX', -1, 1, 0.05).name('Hit X').onFinishChange(reset);
    splitter.add(this.params, 'hitY', -1, 1, 0.05).name('Hit Y').onFinishChange(reset);
    splitter.add(this.params, 'hitSpeed', 0, 100, 1).name('Hit speed').onFinishChange(reset);
    splitter.open();

    const { uniforms } = this.material;
    const glass = gui.addFolder('Glass');
    glass.add(uniforms.uEnvironmentIntensity, 'value', 0, 2, 0.01).name('Environment');
    glass.add(uniforms.uEnvironmentTint, 'value', 0, 1, 0.01).name('Tint');
    glass.add(uniforms.uFresnel, 'value', 0, 2, 0.01).name('Fresnel rim');
    glass.add(uniforms.uSeamDuration, 'value', 0.1, 4, 0.05).name('Seam glow (s)');

    const split = () => { this.currentEntity!.get(MeshSplitter)!.shouldSplit = true; };
    gui.add({ split }, 'split').name('Split Entity');
    gui.add({ reset }, 'reset').name('Reset Entity');
  }
}
