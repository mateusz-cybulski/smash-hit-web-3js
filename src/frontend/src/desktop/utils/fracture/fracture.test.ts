import { fracture } from './fracture';
import { FaceKind } from './polyhedron';
import { getFractureShape } from './shape';
import { getShardMesh } from './shardMesh';
import {
  cross, distance, dot, sub, type Vec3,
} from './vector';

const BOX_CORNERS = new Float32Array([
  -5, -10, -5, 5, -10, -5, 5, 10, -5, -5, 10, -5,
  -5, -10, 5, 5, -10, 5, 5, 10, 5, -5, 10, 5,
]);

// Triangles over BOX_CORNERS (winding does not matter: normals are oriented away from the center).
const BOX_TRIANGLES = [
  [0, 3, 2], [0, 2, 1], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4],
  [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5],
];

const sumVolumes = (volumes: number[]) => volumes.reduce((total, volume) => total + volume, 0);

describe('fracture', () => {
  const box = getFractureShape({ kind: 'hull', points: BOX_CORNERS, triangles: BOX_TRIANGLES });
  const hit: Vec3 = [1, 2, 9];
  const result = fracture(box, hit, { pieces: 48, seed: 7 });

  it('merges coplanar hull triangles into the 6 planes of a box', () => {
    expect(box.planes).toHaveLength(6);
  });

  it('fills the box exactly with the shards', () => {
    expect(result.shards.length).toBeGreaterThan(30);
    expect(sumVolumes(result.shards.map(shard => shard.volume))).toBeCloseTo(10 * 20 * 10, 3);
  });

  it('projects the hit onto the surface and points inward', () => {
    expect(result.impact[2]).toBeCloseTo(5, 6);
    expect(dot(result.inward, [0, 0, -1])).toBeGreaterThan(0.9);
  });

  it('makes shards smaller near the impact', () => {
    const sorted = [...result.shards].sort((a, b) => a.distance - b.distance);
    const near = sumVolumes(sorted.slice(0, 10).map(shard => shard.volume));
    const far = sumVolumes(sorted.slice(-10).map(shard => shard.volume));
    expect(near * 10).toBeLessThan(far);
  });

  it('winds every face counter-clockwise seen from outside', () => {
    for (const shard of result.shards) {
      for (const face of shard.faces) {
        const [a, b, c] = face.vertices;
        expect(dot(cross(sub(b, a), sub(c, a)), face.normal)).toBeGreaterThan(0);
        expect(dot(face.normal, sub(a, shard.center))).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic for a seed', () => {
    const again = fracture(box, hit, { pieces: 48, seed: 7 });
    expect(again.shards.map(shard => shard.center)).toEqual(result.shards.map(shard => shard.center));
  });

  it('marks cracks on the outer surface', () => {
    const meshes = result.shards.map(shard => getShardMesh(shard, box));
    const crackVertices = meshes.reduce((total, mesh) => total + mesh.crack.filter(Boolean).length, 0);
    const surfaceFaces = result.shards.flatMap(shard => shard.faces).filter(face => face.kind === FaceKind.Surface);

    expect(crackVertices).toBeGreaterThan(0);
    expect(surfaceFaces.length).toBeGreaterThan(0);
    meshes.forEach(mesh => expect(mesh.position.length).toBe(mesh.normal.length));
  });
});

describe('sphere fracture', () => {
  const sphere = getFractureShape({ center: [0, 0, 0], kind: 'sphere', radius: 6 });
  const result = fracture(sphere, [0, 0, 20], { pieces: 40, seed: 3 });

  it('stays inside the sphere and fills its volume', () => {
    const volume = sumVolumes(result.shards.map(shard => shard.volume));
    expect(volume).toBeGreaterThan((4 / 3) * Math.PI * 6 ** 3 * 0.98);
    expect(volume).toBeLessThan((4 / 3) * Math.PI * 6 ** 3 * 1.02);

    for (const shard of result.shards) {
      for (const vertex of shard.faces.flatMap(face => face.vertices)) {
        expect(distance(vertex, [0, 0, 0])).toBeLessThan(6 * 1.01);
      }
    }
  });
});
