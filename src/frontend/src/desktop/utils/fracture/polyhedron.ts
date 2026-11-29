import {
  add, average, cross, dot, length, normalize, scale, sub, unique, type Vec3,
} from './vector';

export enum FaceKind {
  /** Part of the object's outer surface. */
  Surface = 0,
  /** Created by a fracture: the inside of the glass. */
  Crack = 1,
}

/** Half-space `dot(normal, point) <= offset`. */
export interface Plane {
  normal: Vec3;
  offset: number;
}

/** Convex polygon, vertices counter-clockwise seen from outside (along -normal). */
export interface Face {
  vertices: Vec3[];
  normal: Vec3;
  kind: FaceKind;
}

/** Closed convex polyhedron as a list of faces. */
export type Polyhedron = Face[];

export const getBoxPolyhedron = (min: Vec3, max: Vec3): Polyhedron => {
  const corner = (x: number, y: number, z: number): Vec3 => [
    x ? max[0] : min[0],
    y ? max[1] : min[1],
    z ? max[2] : min[2],
  ];
  const face = (normal: Vec3, vertices: Vec3[]): Face => ({ kind: FaceKind.Surface, normal, vertices });

  return [
    face([1, 0, 0], [corner(1, 0, 0), corner(1, 1, 0), corner(1, 1, 1), corner(1, 0, 1)]),
    face([-1, 0, 0], [corner(0, 0, 1), corner(0, 1, 1), corner(0, 1, 0), corner(0, 0, 0)]),
    face([0, 1, 0], [corner(0, 1, 0), corner(0, 1, 1), corner(1, 1, 1), corner(1, 1, 0)]),
    face([0, -1, 0], [corner(0, 0, 1), corner(0, 0, 0), corner(1, 0, 0), corner(1, 0, 1)]),
    face([0, 0, 1], [corner(0, 0, 1), corner(1, 0, 1), corner(1, 1, 1), corner(0, 1, 1)]),
    face([0, 0, -1], [corner(0, 1, 0), corner(1, 1, 0), corner(1, 0, 0), corner(0, 0, 0)]),
  ];
};

export const getCentroid = (polyhedron: Polyhedron, epsilon: number): Vec3 =>
  average(unique(polyhedron.flatMap(face => face.vertices), epsilon));

export const getBoundingRadius = (polyhedron: Polyhedron, center: Vec3): number => {
  let radius = 0;
  for (const face of polyhedron) {
    for (const vertex of face.vertices) radius = Math.max(radius, length(sub(vertex, center)));
  }
  return radius;
};

export const getVolume = (polyhedron: Polyhedron, epsilon: number): number => {
  const center = getCentroid(polyhedron, epsilon);
  let volume = 0;

  for (const { vertices } of polyhedron) {
    const first = sub(vertices[0], center);
    for (let index = 1; index + 1 < vertices.length; index++) {
      const second = sub(vertices[index], center);
      const third = sub(vertices[index + 1], center);
      volume += Math.abs(dot(first, cross(second, third))) / 6;
    }
  }

  return volume;
};

/** Orders coplanar points counter-clockwise around `normal`. */
const sortAroundNormal = (points: Vec3[], normal: Vec3): Vec3[] => {
  const center = average(points);
  const tangent = normalize(Math.abs(normal[0]) < 0.9 ? cross(normal, [1, 0, 0]) : cross(normal, [0, 1, 0]));
  const bitangent = cross(normal, tangent);

  return points
    .map(point => {
      const offset = sub(point, center);
      return { angle: Math.atan2(dot(offset, bitangent), dot(offset, tangent)), point };
    })
    .sort((a, b) => a.angle - b.angle)
    .map(({ point }) => point);
};

/**
 * Cuts a convex polyhedron with a plane and keeps the part inside it, closing the cut with a new
 * face of `kind`. Returns the same array when the plane does not cut it.
 */
export const clipPolyhedron = (
  polyhedron: Polyhedron,
  plane: Plane,
  kind: FaceKind,
  epsilon: number,
): Polyhedron => {
  const side = (point: Vec3) => dot(plane.normal, point) - plane.offset;

  if (polyhedron.every(face => face.vertices.every(vertex => side(vertex) <= epsilon))) return polyhedron;

  const kept: Polyhedron = [];
  const cut: Vec3[] = [];

  for (const face of polyhedron) {
    if (face.vertices.every(vertex => side(vertex) < -epsilon)) {
      kept.push(face);
      continue;
    }

    const clipped: Vec3[] = [];
    const count = face.vertices.length;

    for (let index = 0; index < count; index++) {
      const current = face.vertices[index];
      const next = face.vertices[(index + 1) % count];
      const currentSide = side(current);
      const nextSide = side(next);

      if (currentSide <= epsilon) clipped.push(current);

      const isCrossing = (currentSide < -epsilon && nextSide > epsilon) ||
        (currentSide > epsilon && nextSide < -epsilon);
      if (isCrossing) {
        const point = add(current, scale(sub(next, current), currentSide / (currentSide - nextSide)));
        clipped.push(point);
        cut.push(point);
      } else if (Math.abs(currentSide) <= epsilon) {
        cut.push(current);
      }
    }

    const vertices = unique(clipped, epsilon);
    if (vertices.length >= 3) kept.push({ ...face, vertices });
  }

  const cap = unique(cut, epsilon);
  if (cap.length >= 3) kept.push({ kind, normal: plane.normal, vertices: sortAroundNormal(cap, plane.normal) });

  return kept;
};
