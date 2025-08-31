// WebGL cloth rendering with realistic lighting and shading
// This provides hardware-accelerated cloth simulation and rendering

export interface ClothMesh {
  vertices: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

export class WebGLClothRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram | null = null;
  private vertexBuffer: WebGLBuffer | null = null;
  private normalBuffer: WebGLBuffer | null = null;
  private uvBuffer: WebGLBuffer | null = null;
  private indexBuffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;

  // Vertex shader for cloth rendering
  private vertexShaderSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUV;
    
    uniform mat4 uModelViewMatrix;
    uniform mat4 uProjectionMatrix;
    uniform mat3 uNormalMatrix;
    
    varying vec3 vNormal;
    varying vec2 vUV;
    varying vec3 vPosition;
    
    void main() {
      vec4 position = uModelViewMatrix * vec4(aPosition, 1.0);
      vPosition = position.xyz;
      vNormal = normalize(uNormalMatrix * aNormal);
      vUV = aUV;
      
      gl_Position = uProjectionMatrix * position;
    }
  `;

  // Fragment shader with realistic lighting
  private fragmentShaderSource = `
    precision mediump float;
    
    uniform sampler2D uTexture;
    uniform vec3 uLightDirection;
    uniform vec3 uLightColor;
    uniform vec3 uAmbientColor;
    uniform float uShininess;
    uniform float uOpacity;
    
    varying vec3 vNormal;
    varying vec2 vUV;
    varying vec3 vPosition;
    
    void main() {
      vec4 textureColor = texture2D(uTexture, vUV);
      
      // Ambient lighting
      vec3 ambient = uAmbientColor * textureColor.rgb;
      
      // Diffuse lighting
      float diffuseStrength = max(dot(normalize(vNormal), normalize(uLightDirection)), 0.0);
      vec3 diffuse = diffuseStrength * uLightColor * textureColor.rgb;
      
      // Specular lighting
      vec3 viewDirection = normalize(-vPosition);
      vec3 reflectDirection = reflect(-normalize(uLightDirection), normalize(vNormal));
      float specularStrength = pow(max(dot(viewDirection, reflectDirection), 0.0), uShininess);
      vec3 specular = specularStrength * uLightColor;
      
      vec3 finalColor = ambient + diffuse + specular;
      gl_FragColor = vec4(finalColor, textureColor.a * uOpacity);
    }
  `;

  // Cloth physics vertex shader (for GPU-based simulation)
  // Shader for physics computation (unused in current implementation)
  /*
  private clothPhysicsVertexShader = `
    attribute vec3 aPosition;
    attribute vec3 aOriginalPosition;
    attribute vec2 aUV;
    
    uniform float uTime;
    uniform vec2 uWindForce;
    uniform float uGravity;
    uniform float uStiffness;
    uniform vec2 uMousePosition;
    uniform float uMouseInfluence;
    
    varying vec2 vUV;
    
    void main() {
      vec3 position = aPosition;
      
      // Wind effect
      float windEffect = sin(uTime * 2.0 + aUV.x * 10.0) * 0.02;
      position.xy += uWindForce * windEffect;
      
      // Gravity
      position.y -= uGravity * uTime * uTime * 0.5;
      
      // Mouse interaction
      float mouseDistance = distance(aUV, uMousePosition);
      if (mouseDistance < 0.2) {
        float influence = (0.2 - mouseDistance) / 0.2;
        position.xy += influence * uMouseInfluence * 0.1;
      }
      
      // Spring back to original position
      vec3 springForce = (aOriginalPosition - position) * uStiffness;
      position += springForce * 0.1;
      
      vUV = aUV;
      gl_Position = vec4(position, 1.0);
    }
  `;
  */

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl");
    if (!gl) {
      throw new Error("WebGL not supported");
    }
    this.gl = gl;
    this.initShaders();
    this.setupWebGL();
  }

  private initShaders() {
    const vertexShader = this.createShader(
      this.gl.VERTEX_SHADER,
      this.vertexShaderSource
    );
    const fragmentShader = this.createShader(
      this.gl.FRAGMENT_SHADER,
      this.fragmentShaderSource
    );

    if (!vertexShader || !fragmentShader) {
      throw new Error("Failed to create shaders");
    }

    this.program = this.createProgram(vertexShader, fragmentShader);
    if (!this.program) {
      throw new Error("Failed to create shader program");
    }
  }

  private createShader(type: number, source: string): WebGLShader | null {
    const shader = this.gl.createShader(type);
    if (!shader) return null;

    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);

    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      console.error(
        "Shader compilation error:",
        this.gl.getShaderInfoLog(shader)
      );
      this.gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  private createProgram(
    vertexShader: WebGLShader,
    fragmentShader: WebGLShader
  ): WebGLProgram | null {
    const program = this.gl.createProgram();
    if (!program) return null;

    this.gl.attachShader(program, vertexShader);
    this.gl.attachShader(program, fragmentShader);
    this.gl.linkProgram(program);

    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      console.error(
        "Program linking error:",
        this.gl.getProgramInfoLog(program)
      );
      this.gl.deleteProgram(program);
      return null;
    }

    return program;
  }

  private setupWebGL() {
    this.gl.enable(this.gl.DEPTH_TEST);
    this.gl.enable(this.gl.BLEND);
    this.gl.blendFunc(this.gl.SRC_ALPHA, this.gl.ONE_MINUS_SRC_ALPHA);

    // Create buffers
    this.vertexBuffer = this.gl.createBuffer();
    this.normalBuffer = this.gl.createBuffer();
    this.uvBuffer = this.gl.createBuffer();
    this.indexBuffer = this.gl.createBuffer();
  }

  loadTexture(image: HTMLImageElement): WebGLTexture | null {
    const texture = this.gl.createTexture();
    if (!texture) return null;

    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
    this.gl.texImage2D(
      this.gl.TEXTURE_2D,
      0,
      this.gl.RGBA,
      this.gl.RGBA,
      this.gl.UNSIGNED_BYTE,
      image
    );

    // Generate mipmaps for better quality
    this.gl.generateMipmap(this.gl.TEXTURE_2D);

    // Set texture parameters
    this.gl.texParameteri(
      this.gl.TEXTURE_2D,
      this.gl.TEXTURE_WRAP_S,
      this.gl.CLAMP_TO_EDGE
    );
    this.gl.texParameteri(
      this.gl.TEXTURE_2D,
      this.gl.TEXTURE_WRAP_T,
      this.gl.CLAMP_TO_EDGE
    );
    this.gl.texParameteri(
      this.gl.TEXTURE_2D,
      this.gl.TEXTURE_MIN_FILTER,
      this.gl.LINEAR_MIPMAP_LINEAR
    );
    this.gl.texParameteri(
      this.gl.TEXTURE_2D,
      this.gl.TEXTURE_MAG_FILTER,
      this.gl.LINEAR
    );

    this.texture = texture;
    return texture;
  }

  updateMesh(mesh: ClothMesh) {
    if (!this.program) return;

    // Update vertex buffer
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.vertexBuffer);
    this.gl.bufferData(
      this.gl.ARRAY_BUFFER,
      mesh.vertices,
      this.gl.DYNAMIC_DRAW
    );

    // Update normal buffer
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.normalBuffer);
    this.gl.bufferData(
      this.gl.ARRAY_BUFFER,
      mesh.normals,
      this.gl.DYNAMIC_DRAW
    );

    // Update UV buffer
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.uvBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, mesh.uvs, this.gl.STATIC_DRAW);

    // Update index buffer
    this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    this.gl.bufferData(
      this.gl.ELEMENT_ARRAY_BUFFER,
      mesh.indices,
      this.gl.STATIC_DRAW
    );
  }

  render(
    modelViewMatrix: Float32Array,
    projectionMatrix: Float32Array,
    normalMatrix: Float32Array,
    lightDirection: [number, number, number] = [0, 1, 1],
    opacity: number = 1.0
  ) {
    if (!this.program || !this.texture) return;

    this.gl.useProgram(this.program);

    // Set uniforms
    const uModelViewMatrix = this.gl.getUniformLocation(
      this.program,
      "uModelViewMatrix"
    );
    const uProjectionMatrix = this.gl.getUniformLocation(
      this.program,
      "uProjectionMatrix"
    );
    const uNormalMatrix = this.gl.getUniformLocation(
      this.program,
      "uNormalMatrix"
    );
    const uLightDirection = this.gl.getUniformLocation(
      this.program,
      "uLightDirection"
    );
    const uLightColor = this.gl.getUniformLocation(this.program, "uLightColor");
    const uAmbientColor = this.gl.getUniformLocation(
      this.program,
      "uAmbientColor"
    );
    const uShininess = this.gl.getUniformLocation(this.program, "uShininess");
    const uOpacity = this.gl.getUniformLocation(this.program, "uOpacity");

    this.gl.uniformMatrix4fv(uModelViewMatrix, false, modelViewMatrix);
    this.gl.uniformMatrix4fv(uProjectionMatrix, false, projectionMatrix);
    this.gl.uniformMatrix3fv(uNormalMatrix, false, normalMatrix);
    this.gl.uniform3fv(uLightDirection, lightDirection);
    this.gl.uniform3fv(uLightColor, [1.0, 1.0, 1.0]);
    this.gl.uniform3fv(uAmbientColor, [0.2, 0.2, 0.2]);
    this.gl.uniform1f(uShininess, 32.0);
    this.gl.uniform1f(uOpacity, opacity);

    // Bind texture
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
    const uTexture = this.gl.getUniformLocation(this.program, "uTexture");
    this.gl.uniform1i(uTexture, 0);

    // Set up attributes
    const aPosition = this.gl.getAttribLocation(this.program, "aPosition");
    const aNormal = this.gl.getAttribLocation(this.program, "aNormal");
    const aUV = this.gl.getAttribLocation(this.program, "aUV");

    // Bind and set vertex attributes
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.vertexBuffer);
    this.gl.enableVertexAttribArray(aPosition);
    this.gl.vertexAttribPointer(aPosition, 3, this.gl.FLOAT, false, 0, 0);

    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.normalBuffer);
    this.gl.enableVertexAttribArray(aNormal);
    this.gl.vertexAttribPointer(aNormal, 3, this.gl.FLOAT, false, 0, 0);

    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.uvBuffer);
    this.gl.enableVertexAttribArray(aUV);
    this.gl.vertexAttribPointer(aUV, 2, this.gl.FLOAT, false, 0, 0);

    // Draw
    this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    this.gl.drawElements(this.gl.TRIANGLES, 0, this.gl.UNSIGNED_SHORT, 0);
  }

  // Calculate normals for the mesh
  static calculateNormals(
    vertices: Float32Array,
    indices: Uint16Array
  ): Float32Array {
    const normals = new Float32Array(vertices.length);

    // Calculate face normals and accumulate vertex normals
    for (let i = 0; i < indices.length; i += 3) {
      const i1 = indices[i] * 3;
      const i2 = indices[i + 1] * 3;
      const i3 = indices[i + 2] * 3;

      // Get vertices
      const v1 = [vertices[i1], vertices[i1 + 1], vertices[i1 + 2]];
      const v2 = [vertices[i2], vertices[i2 + 1], vertices[i2 + 2]];
      const v3 = [vertices[i3], vertices[i3 + 1], vertices[i3 + 2]];

      // Calculate face normal
      const u = [v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]];
      const v = [v3[0] - v1[0], v3[1] - v1[1], v3[2] - v1[2]];

      const normal = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];

      // Normalize
      const length = Math.sqrt(
        normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2
      );
      if (length > 0) {
        normal[0] /= length;
        normal[1] /= length;
        normal[2] /= length;
      }

      // Accumulate to vertex normals
      normals[i1] += normal[0];
      normals[i1 + 1] += normal[1];
      normals[i1 + 2] += normal[2];

      normals[i2] += normal[0];
      normals[i2 + 1] += normal[1];
      normals[i2 + 2] += normal[2];

      normals[i3] += normal[0];
      normals[i3 + 1] += normal[1];
      normals[i3 + 2] += normal[2];
    }

    // Normalize vertex normals
    for (let i = 0; i < normals.length; i += 3) {
      const length = Math.sqrt(
        normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2
      );
      if (length > 0) {
        normals[i] /= length;
        normals[i + 1] /= length;
        normals[i + 2] /= length;
      }
    }

    return normals;
  }

  dispose() {
    if (this.program) {
      this.gl.deleteProgram(this.program);
    }
    if (this.vertexBuffer) this.gl.deleteBuffer(this.vertexBuffer);
    if (this.normalBuffer) this.gl.deleteBuffer(this.normalBuffer);
    if (this.uvBuffer) this.gl.deleteBuffer(this.uvBuffer);
    if (this.indexBuffer) this.gl.deleteBuffer(this.indexBuffer);
    if (this.texture) this.gl.deleteTexture(this.texture);
  }
}
