import type { Shard } from './fracture';
import { type Face, FaceKind } from './polyhedron';
import type { FractureShape } from './shape';
import {
  average, dot, isNear, length, normalize, scale, sub, type Vec3,
} from './vector';

/** Non-indexed triangles of one shard, positioned relative to the shard's center. */
export interface ShardMesh {
  center: Vec3;
  volume: number;
  distance: number;
  position: Float32Array;
  normal: Float32Array;
  /**
   * Distance to the polygon edge the triangle belongs to (0 on the edge). The glass shader draws
   * the crack lines from it with `fwidth`, so they stay one pixel sharp at any distance.
   */
  edge: Float32Array;
  /** 1 when that edge lies on a fracture (a crack face or a surface edge bordering one), else 0. */
  crack: Float32Array;
  /** Unit vector in the face's plane from that edge towards the face's middle: tilts the bevel. */
  inward: Float32Array;
}

/** Edge distance large enough that no line is drawn (between facets of a smooth sphere). */
const NO_EDGE = 1e3;

const isCrackEdge = (faces: Face[], face: Face, start: Vec3, end: Vec3, epsilon: number): boolean =>
  face.kind === FaceKind.Crack ||
  faces.some(other => other !== face &&
    other.kind === FaceKind.Crack &&
    other.vertices.some(vertex => isNear(vertex, start, epsilon)) &&
    other.vertices.some(vertex => isNear(vertex, end, epsilon)));

/**
 * Each face is triangulated as a fan from its centroid, one triangle per polygon edge: the
 * centroid carries its distance to that edge and the edge's ends carry 0, so the interpolated
 * value is the exact distance to the edge.
 */
export const getShardMesh = (shard: Shard, shape: FractureShape): ShardMesh => {
  const epsilon = shape.size * 1e-5;
  const triangles = shard.faces.reduce((total, face) => total + face.vertices.length, 0);
  const position = new Float32Array(triangles * 9);
  const normal = new Float32Array(triangles * 9);
  const edge = new Float32Array(triangles * 3);
  const crack = new Float32Array(triangles * 3);
  const inward = new Float32Array(triangles * 9);
  let vertex = 0;

  const normalAt = (face: Face, point: Vec3): Vec3 =>
    shape.sphereRadius && face.kind === FaceKind.Surface ? normalize(sub(point, shape.center)) : face.normal;

  const push = (face: Face, point: Vec3, edgeDistance: number, isCrack: boolean, towardsMiddle: Vec3) => {
    position.set(sub(point, shard.center), vertex * 3);
    normal.set(normalAt(face, point), vertex * 3);
    inward.set(towardsMiddle, vertex * 3);
    edge[vertex] = edgeDistance;
    crack[vertex] = isCrack ? 1 : 0;
    vertex++;
  };

  for (const face of shard.faces) {
    const middle = average(face.vertices);
    const count = face.vertices.length;

    for (let index = 0; index < count; index++) {
      const start = face.vertices[index];
      const end = face.vertices[(index + 1) % count];
      const along = normalize(sub(end, start));
      const toMiddle = sub(middle, start);
      const perpendicular = sub(toMiddle, scale(along, dot(toMiddle, along)));
      const middleDistance = length(perpendicular);
      const towardsMiddle = normalize(perpendicular);
      const isCrack = isCrackEdge(shard.faces, face, start, end, epsilon);
      // Facets of a smooth sphere meet without a visible edge.
      const isHidden = !isCrack && !!shape.sphereRadius && face.kind === FaceKind.Surface;

      push(face, middle, isHidden ? NO_EDGE : middleDistance, isCrack, towardsMiddle);
      push(face, start, isHidden ? NO_EDGE : 0, isCrack, towardsMiddle);
      push(face, end, isHidden ? NO_EDGE : 0, isCrack, towardsMiddle);
    }
  }

  return {
    center: shard.center,
    crack,
    distance: shard.distance,
    edge,
    inward,
    normal,
    position,
    volume: shard.volume,
  };
};
