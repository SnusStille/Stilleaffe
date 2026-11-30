import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTorsoGeometry, TEAM_JERSEYS } from '@/components/three/sweden-jerseys';

describe('Sweden 3D jerseys geometry & orientation', () => {
  it('uses ANDREEN as display label for username affe while keeping account id intact', () => {
    const andreen = TEAM_JERSEYS.find((j) => j.username === 'affe');
    expect(andreen).toBeTruthy();
    expect(andreen?.label).toBe('ANDREEN');
    expect(TEAM_JERSEYS.map((j) => j.label)).toEqual(['FREDLAND', 'STILLE', 'ANDREEN']);
  });

  it('has outward-facing normals and non-mirrored right-side-up UVs on both front and back faces', () => {
    const geo = createTorsoGeometry();
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const idx = geo.getIndex()!;

    let backFaces = 0;
    let frontFaces = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const faceNorm = new THREE.Vector3();
    const center = new THREE.Vector3();

    for (let i = 0; i < idx.count; i += 3) {
      const i0 = idx.getX(i);
      const i1 = idx.getX(i + 1);
      const i2 = idx.getX(i + 2);
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      center.copy(a).add(b).add(c).divideScalar(3);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      faceNorm.crossVectors(ab, ac).normalize();

      // Middle of back shell (+Z) must face +Z; middle of front shell (-Z) must face -Z
      if (Math.abs(center.x) < 0.25 && Math.abs(center.y) < 0.4) {
        if (center.z > 0.05) {
          backFaces++;
          expect(faceNorm.z).toBeGreaterThan(0.8);
          expect(norm.getZ(i0)).toBeGreaterThan(0.8);
        } else if (center.z < -0.05) {
          frontFaces++;
          expect(faceNorm.z).toBeLessThan(-0.8);
          expect(norm.getZ(i0)).toBeLessThan(-0.8);
        }
      }
    }
    expect(backFaces).toBeGreaterThan(100);
    expect(frontFaces).toBeGreaterThan(100);

    // Verify UV orientation in camera view (+Z) for BOTH back (rotY = 0) and front (rotY = PI):
    // With CanvasTexture.flipY = true: screen-right must increase u, screen-up must increase v
    const segX = 36;
    const rowLen = segX * 2 + 2;
    const midRow = 16 * rowLen;

    // Back shell (rotY = 0): k=segX is screen-left (x < 0, u=0.0), k=0 is screen-right (x > 0, u=0.5)
    const backScreenLeft = midRow + segX;
    const backScreenRight = midRow;
    expect(pos.getX(backScreenRight)).toBeGreaterThan(pos.getX(backScreenLeft));
    expect(uv.getX(backScreenRight)).toBeGreaterThan(uv.getX(backScreenLeft));
    expect(uv.getX(backScreenLeft)).toBeCloseTo(0, 5);
    expect(uv.getX(backScreenRight)).toBeCloseTo(0.5, 5);

    // Front shell (rotY = PI -> world_x = -local_x): k=cols+1 is screen-left (local x > 0, u=0.5), k=segX+1 is screen-right (local x < 0, u=1.0)
    const frontScreenLeft = midRow + segX * 2 + 1;
    const frontScreenRight = midRow + segX + 1;
    expect(-pos.getX(frontScreenRight)).toBeGreaterThan(-pos.getX(frontScreenLeft));
    expect(uv.getX(frontScreenRight)).toBeGreaterThan(uv.getX(frontScreenLeft));
    expect(uv.getX(frontScreenLeft)).toBeCloseTo(0.5, 5);
    expect(uv.getX(frontScreenRight)).toBeCloseTo(1.0, 5);

    // Vertical orientation: top row v = 1, bottom row v = 0
    expect(uv.getY(0)).toBeCloseTo(0, 5);
    expect(uv.getY(pos.count - 1)).toBeCloseTo(1, 5);

    geo.dispose();
  });
});
