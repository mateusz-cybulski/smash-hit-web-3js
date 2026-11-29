import {
  clipPolyhedron, type Face, FaceKind, getBoundingRadius, getBoxPolyhedron, getCentroid, getVolume, type Polyhedron,
} from './polyhedron';
import { type FractureShape, getSurfaceDistance, projectToSurface } from './shape';
import {
  add, createRandom, distance, dot, normalize, scale, sub, type Vec3,
} from './vector';

export interface FractureOptions {
  /** Number of seeds tried for; some fall outside the shape or produce empty cells. */
  pieces: number;
  seed: number;
  /** Direction of the hit (e.g. the ball's velocity); default: from the hit towards the center. */
  direction?: Vec3;
}

export interface Shard {
  faces: Face[];
  center: Vec3;
  radius: number;
  volume: number;
  /** Distance of the shard's center from the impact point. */
  distance: number;
}

export interface Fracture {
  impact: Vec3;
  /** Unit vector from the impact into the object (the direction of the hit). */
  inward: Vec3;
  shards: Shard[];
}

/** Smallest seed distance from the impact, relative to the shape's size. */
const NEAREST_SEED = 0.02;
/** Larger exponents pack seeds (so small shards) tighter around the impact. */
const CLUSTERING = 1.15;
/** How much seeds lean from the hemisphere into the cone along the hit direction. */
const CONE_BIAS = 0.35;

/**
 * Seeds of the Voronoi cells: log-distributed distance from the impact, so shards are tiny where
 * the glass was hit and large far from it, inside a cone pointing into the object.
 */
const getSeeds = (shape: FractureShape, impact: Vec3, inward: Vec3, options: FractureOptions): Vec3[] => {
  const random = createRandom(options.seed);
  const nearest = shape.size * NEAREST_SEED;
  const farthest = shape.size * 2;
  const margin = shape.size * 0.01;
  const seeds: Vec3[] = [];

  for (let attempt = 0; seeds.length < options.pieces && attempt < options.pieces * 40; attempt++) {
    const reach = nearest * (farthest / nearest) ** (random() ** CLUSTERING);
    let direction = normalize([random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]);
    if (dot(direction, inward) < 0) direction = scale(direction, -1);

    const seed = add(impact, scale(normalize(add(direction, scale(inward, CONE_BIAS))), reach));
    if (getSurfaceDistance(shape, seed) < -margin) seeds.push(seed);
  }

  // A shape too thin for any seed still breaks off as a single piece.
  return seeds.length ? seeds : [shape.center];
};

/**
 * The Voronoi cell of `seeds[index]` inside the shape. It starts as the shape's bounding box and
 * is cut by the bisecting plane of each neighbour, nearest first; once a neighbour is farther
 * than twice the cell's radius no later one can reach the cell. The shape's own planes cut last.
 */
const getCell = (shape: FractureShape, seeds: Vec3[], index: number, epsilon: number): Polyhedron | null => {
  const seed = seeds[index];
  const neighbours = seeds
    .filter((_, other) => other !== index)
    .map(point => ({ distance: distance(point, seed), point }))
    .sort((a, b) => a.distance - b.distance);

  let cell = getBoxPolyhedron(shape.min, shape.max);
  let radius = getBoundingRadius(cell, seed);

  for (const neighbour of neighbours) {
    if (neighbour.distance / 2 > radius) break;

    const normal = normalize(sub(neighbour.point, seed));
    const middle = scale(add(neighbour.point, seed), 0.5);
    const clipped = clipPolyhedron(cell, { normal, offset: dot(normal, middle) }, FaceKind.Crack, epsilon);

    if (clipped.length < 4) return null;
    if (clipped !== cell) {
      cell = clipped;
      radius = getBoundingRadius(cell, seed);
    }
  }

  const center = getCentroid(cell, epsilon);
  const reach = getBoundingRadius(cell, center);

  for (const plane of shape.planes) {
    if (dot(plane.normal, center) + reach <= plane.offset) continue;

    cell = clipPolyhedron(cell, plane, FaceKind.Surface, epsilon);
    if (cell.length < 4) return null;
  }

  return cell;
};

/** Breaks a convex shape into convex 3D Voronoi shards around `hit` (projected onto the surface). */
export const fracture = (shape: FractureShape, hit: Vec3, options: FractureOptions): Fracture => {
  const impact = projectToSurface(shape, hit);
  const towardsCenter = normalize(sub(shape.center, impact));
  // A hit grazing the surface still breaks the glass into it, not along it.
  const inward = options.direction && dot(normalize(options.direction), towardsCenter) > 0.2
    ? normalize(options.direction)
    : towardsCenter;
  const epsilon = shape.size * 1e-6;
  const seeds = getSeeds(shape, impact, inward, options);
  const shards: Shard[] = [];

  for (let index = 0; index < seeds.length; index++) {
    const faces = getCell(shape, seeds, index, epsilon);
    if (!faces) continue;

    const volume = getVolume(faces, epsilon);
    if (volume < shape.size ** 3 * 1e-9) continue;

    const center = getCentroid(faces, epsilon);
    shards.push({
      center,
      distance: distance(center, impact),
      faces,
      radius: getBoundingRadius(faces, center),
      volume,
    });
  }

  return { impact, inward, shards };
};
