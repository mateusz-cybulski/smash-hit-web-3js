import { fracture } from '@desktop/utils/fracture/fracture';
import { type FractureShapeSource, getFractureShape } from '@desktop/utils/fracture/shape';
import { getShardMesh, type ShardMesh } from '@desktop/utils/fracture/shardMesh';
import type { Vec3 } from '@desktop/utils/fracture/vector';
import QuickHull from 'quickhull3d';

export type FractureWorkerShape =
  | { kind: 'sphere'; center: Vec3; radius: number }
  /** Mesh vertex positions (x, y, z, ...); the fracture uses their convex hull. */
  | { kind: 'hull'; points: Float32Array };

export interface FractureRequest {
  id: number;
  shape: FractureWorkerShape;
  hit: Vec3;
  pieces: number;
  seed: number;
  /** Direction of the hit in the shape's space, when known. */
  direction?: Vec3;
}

export interface FractureResponse {
  id: number;
  impact: Vec3;
  inward: Vec3;
  /** Half of the shape's bounding box diagonal. */
  size: number;
  shards: ShardMesh[];
}

const getShapeSource = (shape: FractureWorkerShape): FractureShapeSource => {
  if (shape.kind === 'sphere') return shape;

  const points: Vec3[] = [];
  for (let index = 0; index < shape.points.length; index += 3) {
    points.push([shape.points[index], shape.points[index + 1], shape.points[index + 2]]);
  }

  return { kind: 'hull', points: shape.points, triangles: QuickHull(points) };
};

self.onmessage = (event: MessageEvent<FractureRequest>) => {
  const { direction, hit, id, pieces, seed } = event.data;
  const shape = getFractureShape(getShapeSource(event.data.shape));
  const result = fracture(shape, hit, { direction, pieces, seed });
  const shards = result.shards.map(shard => getShardMesh(shard, shape));
  const response: FractureResponse = { id, impact: result.impact, inward: result.inward, shards, size: shape.size };

  const buffers = shards.flatMap(({ crack, edge, inward, normal, position }) =>
    [position, normal, edge, crack, inward].map(array => array.buffer));
  self.postMessage(response, { transfer: buffers });
};
