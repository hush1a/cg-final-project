'use strict';

// ============================================================================
// TASK 2. 태양 방향에 따른 조명 구현
// 이 파일만 수정하세요.
// ============================================================================

function getTask2FragmentShaderSource() {
  return `
    precision mediump float;

    uniform sampler2D uTexture;
    uniform vec3 uSunPosition;
    uniform bool uIsSun;

    varying vec3 vWorldPosition;
    varying vec3 vNormal;
    varying vec2 vTexCoord;

    void main() {
      vec4 textureColor = texture2D(uTexture, vTexCoord);

      if (uIsSun) {
        gl_FragColor = textureColor;
        return;
      }

      vec3 normal = normalize(vNormal);
      
      // TODO 2-1. vNormal을 단위 벡터로 만드세요.
      // TODO 2-1. Normalize vNormal into a unit vector.


      vec3 lightDir = normalize(uSunPosition - vWorldPosition);

      // TODO 2-2. 현재 fragment에서 태양으로 향하는 단위 벡터를 구하세요.
      // TODO 2-2. Compute the unit vector pointing from the current fragment toward the sun.

      float diffuse = max(dot(normal, lightDir), 0.0);

      // TODO 2-3. 법선과 빛 방향의 내적으로 diffuse 값을 구하세요.
      // TODO 2-3. Compute the diffuse value using the dot product of the normal and the light direction.

      // TODO 2-4. 주변광 0.12와 diffuse를 결합해 brightness를 계산하세요.
      // 아래 값은 Shader가 컴파일되도록 넣어 둔 임시값입니다.
      // TODO 2-4. Calculate brightness by combining an ambient light of 0.12 with the diffuse value.
      // The value below is a placeholder so the shader compiles.

      float brightness = 0.12 + diffuse;

      gl_FragColor = vec4(textureColor.rgb * brightness, textureColor.a);
    }
  `;
}

window.getTask2FragmentShaderSource = getTask2FragmentShaderSource;

