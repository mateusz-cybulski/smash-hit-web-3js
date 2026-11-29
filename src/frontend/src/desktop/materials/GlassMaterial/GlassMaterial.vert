// Debris only (see MeshSplitterSystem); missing on intact meshes, where uCrackLines is 0.
attribute float aEdge;
attribute float aCrack;
attribute vec3 aInward;
attribute float aRelease;

// View-space normal: the refraction below was tuned with it.
varying vec3 vWorldNormal;
varying vec3 vEyeVector;
// World-space normal and position for the reflections and lighting.
varying vec3 vNormal;
varying vec3 vPosition;
varying vec3 vInward;
varying float vEdge;
varying float vCrack;
varying float vRelease;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPos;

  gl_Position = projectionMatrix * mvPosition;

  vec3 transformedNormal = normalMatrix * normal;

  vWorldNormal = normalize(transformedNormal);
  vEyeVector = normalize(worldPos.xyz - cameraPosition);
  vNormal = mat3(modelMatrix) * normal;
  vPosition = worldPos.xyz;
  vInward = mat3(modelMatrix) * aInward;
  vEdge = aEdge;
  vCrack = aCrack;
  vRelease = aRelease;
}
