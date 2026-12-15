'use strict';

// ============================================================================
// TASK 3. 지구와 달의 공전·자전 구현
// 이 파일만 수정하세요.
// TASK 3. Implement the orbit and rotation of the Earth and the Moon
// Modify only this file.
// ============================================================================

function calculateSceneState(time, config) {
  const {
    EARTH_ORBIT_RADIUS,
    MOON_ORBIT_RADIUS,
    EARTH_ORBIT_SPEED,
    MOON_ORBIT_SPEED,
    EARTH_ROTATION_SPEED,
    MOON_RADIUS,
  } = config;

  // TODO 3-1. time과 각속도를 이용해 지구와 달의 공전 각도를 구하세요.
  // TODO 3-1. Use time and angular velocity to compute the orbital angles of the Earth and the Moon.
  const earthOrbitAngle = time * EARTH_ORBIT_SPEED;
  const moonOrbitAngle = time * MOON_ORBIT_SPEED;

  // TODO 3-2. 지구의 태양 공전 위치를 계산하세요.
  // TODO 3-2. Calculate the Earth's position in its orbit around the Sun.
  const earthPosition = [EARTH_ORBIT_RADIUS * Math.cos(earthOrbitAngle), 0, - EARTH_ORBIT_RADIUS * Math.sin(earthOrbitAngle),];

  // TODO 3-3. 지구 위치를 기준으로 달의 공전 위치를 계산하세요.
  // TODO 3-3. Calculate the Moon's orbital position relative to the Earth's position.
  const moonPosition = [
    earthPosition[0] + MOON_ORBIT_RADIUS * Math.cos(moonOrbitAngle),
    0,
    earthPosition[2] - MOON_ORBIT_RADIUS * Math.sin(moonOrbitAngle),
  ];

  // TODO 3-4. 이동과 자전을 조합해 지구의 Model Matrix를 만드세요.
  // TODO 3-4. Build the Earth's Model Matrix by combining translation and rotation.
  const earthRotationAngle = time * EARTH_ROTATION_SPEED;
  const earthModelMatrix = multiply(
  translation(...earthPosition),
  rotationY(earthRotationAngle)
);

  // TODO 3-5. 달의 Model Matrix를 만드세요.
  // 달의 공전 각도를 자전에도 적용하여 조석 고정을 구현합니다.
  // TODO 3-5. Build the Moon's Model Matrix.
  // Apply the Moon's orbital angle to its rotation as well to implement tidal locking.

  const moonModelMatrix = multiply(
    translation(...moonPosition),
    multiply(rotationY(moonOrbitAngle), 
    scaling(MOON_RADIUS))
  );

  return {
    earthOrbitAngle,
    moonOrbitAngle,
    earthPosition,
    moonPosition,
    earthModelMatrix,
    moonModelMatrix,
  };
}

window.calculateSceneState = calculateSceneState;

