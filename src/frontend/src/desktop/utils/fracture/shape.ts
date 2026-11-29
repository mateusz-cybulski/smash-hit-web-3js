import type { Plane } from './polyhedron';
import {
  add, cross, distance, dot, length, normalize, scale, sub, type Vec3,
} from './vector';

/** Convex volume that is fractured: the intersection of `planes`. */
export interface FractureShape {
  planes: Plane[];
  min: Vec3;
  max: Vec3;
  center: Vec3;
  /** Half of the bounding box diagonal: the scale every tolerance and distance is relative to. */
  size: number;
  /** Set for spheres: surface normals are taken from the center, so the debris stays smooth. */
  sphereRadius?: number;
}

export type FractureShapeSource =
  | { kind: 'sphere'; center: Vec3; radius: number }
  /** Convex hull: its points and their triangles (index triples, e.g. from quickhull3d). */
  | { kind: 'hull'; points: Float32Array; triangles: number[][] };

/** Planes tangent to a sphere, spread evenly with a Fibonacci lattice. */
const SPHERE_PLANES = 480;

const getBounds = (points: Vec3[]) => {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const point of points) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], point[axis]);
      max[axis] = Math.max(max[axis], point[axis]);
    }
  }
  return { min, max };
};

const withBounds = (planes: Plane[], points: Vec3[], sphereRadius?: number): FractureShape => {
  const { min, max } = getBounds(points);
  const center = scale(add(min, max), 0.5);
  return { center, max, min, planes, size: distance(max, min) / 2, sphereRadius };
};

const getSphereShape = (center: Vec3, radius: number): FractureShape => {
  const planes: Plane[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let index = 0; index < SPHERE_PLANES; index++) {
    const y = 1 - ((index + 0.5) / SPHERE_PLANES) * 2;
    const ring = Math.sqrt(1 - y * y);
    const angle = index * goldenAngle;
    const normal: Vec3 = [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
    planes.push({ normal, offset: dot(normal, center) + radius });
  }

  const corners: Vec3[] = [sub(center, [radius, radius, radius]), add(center, [radius, radius, radius])];
  return withBounds(planes, corners, radius);
};

/** Planes of a convex hull, coplanar hull triangles merged into one plane. */
const getHullShape = (flat: Float32Array, triangles: number[][]): FractureShape => {
  const points: Vec3[] = [];
  for (let index = 0; index < flat.length; index += 3) points.push([flat[index], flat[index + 1], flat[index + 2]]);

  const { min, max } = getBounds(points);
  const center = scale(add(min, max), 0.5);
  const epsilon = distance(max, min) * 1e-5;
  const planes: Plane[] = [];

  for (const [a, b, c] of triangles) {
    const area = cross(sub(points[b], points[a]), sub(points[c], points[a]));
    if (length(area) <= epsilon * epsilon) continue;

    let normal = normalize(area);
    if (dot(normal, sub(points[a], center)) < 0) normal = scale(normal, -1);

    const offset = dot(normal, points[a]);
    const isKnown = planes.some(plane =>
      dot(plane.normal, normal) > 1 - 1e-6 && Math.abs(plane.offset - offset) < epsilon);
    if (!isKnown) planes.push({ normal, offset });
  }

  return withBounds(planes, points);
};

export const getFractureShape = (source: FractureShapeSource): FractureShape =>
  source.kind === 'sphere'
    ? getSphereShape(source.center, source.radius)
    : getHullShape(source.points, source.triangles);

/** Signed distance to the shape's boundary: negative inside. */
export const getSurfaceDistance = (shape: FractureShape, point: Vec3): number =>
  Math.max(...shape.planes.map(plane => dot(plane.normal, point) - plane.offset));

/** Where the ray from the shape's center towards `point` leaves the shape. */
export const projectToSurface = (shape: FractureShape, point: Vec3): Vec3 => {
  const direction = normalize(sub(point, shape.center));
  let travel = Infinity;

  for (const plane of shape.planes) {
    const along = dot(plane.normal, direction);
    if (along > 1e-9) travel = Math.min(travel, (plane.offset - dot(plane.normal, shape.center)) / along);
  }

  return Number.isFinite(travel) ? add(shape.center, scale(direction, travel)) : point;
};
