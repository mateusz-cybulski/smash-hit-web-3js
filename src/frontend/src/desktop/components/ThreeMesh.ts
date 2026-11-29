import type { LineSegments, Mesh } from 'three';

class ThreeMesh {
  /** Rendered object: a mesh, or line segments (e.g. the streaks of ShatterDust). */
  mesh!: Mesh | LineSegments;
  usesGlobalUniforms = false;
}

export default ThreeMesh;