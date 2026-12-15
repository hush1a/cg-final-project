'use strict';

// ============================================================================
// TASK 1. 구 메시와 UV 좌표 생성
// 이 파일만 수정하세요.
// TASK 1. Generate the sphere mesh and UV coordinates
// Modify only this file.
// ============================================================================

function createSphere(latitudeBands, longitudeBands) {
  const positions = [];
  const normals = [];
  const texCoords = [];
  const indices = [];

  for (let latitude = 0; latitude <= latitudeBands; latitude++) {
    const theta = latitude * Math.PI / latitudeBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let longitude = 0; longitude <= longitudeBands; longitude++) {
      const phi = longitude * 2 * Math.PI / longitudeBands;

      const x = Math.cos(phi)*sinTheta;
      const y = cosTheta;
      const z = Math.sin(phi)*sinTheta;
      // TODO 1-1. 구 표면의 x, y, z를 계산하세요.
      // TODO 1-1. Calculate the x, y, z coordinates on the sphere's surface.

      positions.push(x, y, z);
      normals.push(x, y, z);
      // TODO 1-2. positions와 normals에 값을 저장하세요.
      // 단위 구에서는 정점 위치와 법선 방향이 같습니다.
      // TODO 1-2. Store the values in positions and normals.
      // For a unit sphere, the vertex position and the normal direction are the same.

      const u = 1 - longitude / longitudeBands;
      const v = 1 - (latitude / latitudeBands);

      texCoords.push(u, v);

      // TODO 1-3. 경도와 위도를 0~1 범위의 UV 좌표로 변환해 저장하세요.
      // TODO 1-3. Convert longitude and latitude to UV coordinates in the 0–1 range and store them.
    }
  }

  for (let latitude = 0; latitude < latitudeBands; latitude++) {
    for (let longitude = 0; longitude < longitudeBands; longitude++) {
      const first = latitude * (longitudeBands + 1) + longitude;
      const second = first + longitudeBands + 1;

      indices.push(first, second, first + 1);
      indices.push(second, second + 1, first + 1);  

      // TODO 1-4. 인접한 정점 네 개를 삼각형 두 개로 연결하세요.
      // TODO 1-4. Connect four adjacent vertices into two triangles.
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices),
  };
}

window.createSphere = createSphere;

