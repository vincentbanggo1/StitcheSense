// Composite cloth renderer that integrates TPS, WebGL, Three.js, and Perspective transforms
import {
  ThinPlateSpline,
  type ControlPoint,
  ClothSimulation,
} from "./thinPlateSpline";
import { WebGLClothRenderer, type ClothMesh } from "./webglClothRenderer";
import { ThreeJSClothRenderer } from "./threeJSClothRenderer";
// Perspective available: import { PerspectiveClothRenderer, type PerspectiveQuad } from "./perspectiveClothRenderer";

export const RenderMode = {
  CANVAS_2D: "canvas2d",
  WEBGL: "webgl",
  THREEJS: "threejs",
  PERSPECTIVE: "perspective", // Add perspective + TPS hybrid mode
} as const;

export type RenderMode = (typeof RenderMode)[keyof typeof RenderMode];

export interface ClothRenderOptions {
  mode: RenderMode;
  enablePhysics: boolean;
  enableWindEffect: boolean;
  enableCollision: boolean;
  opacity: number;
  quality: "low" | "medium" | "high";
}

export class CompositeClothRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private webglRenderer: WebGLClothRenderer | null = null;
  private threeJSRenderer: ThreeJSClothRenderer | null = null;
  // private perspectiveRenderer: PerspectiveClothRenderer | null = null; // Available for future use
  private clothSimulation: ClothSimulation | null = null;
  private tps: ThinPlateSpline | null = null;
  private options: ClothRenderOptions;
  private garmentImage: HTMLImageElement | null = null;
  private animationId: number | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    options: Partial<ClothRenderOptions> = {}
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get 2D context from canvas");
    }
    this.ctx = ctx;

    this.options = {
      mode: RenderMode.CANVAS_2D,
      enablePhysics: true,
      enableWindEffect: false,
      enableCollision: true,
      opacity: 0.85,
      quality: "medium",
      ...options,
    };

    this.initializeRenderer();
  }

  private initializeRenderer() {
    switch (this.options.mode) {
      case RenderMode.WEBGL:
        try {
          this.webglRenderer = new WebGLClothRenderer(this.canvas);
        } catch {
          console.warn("WebGL not available, falling back to Canvas 2D");
          this.options.mode = RenderMode.CANVAS_2D;
        }
        break;

      case RenderMode.THREEJS:
        try {
          this.threeJSRenderer = new ThreeJSClothRenderer(
            this.canvas,
            this.canvas.width,
            this.canvas.height
          );
        } catch {
          console.warn(
            "Three.js initialization failed, falling back to Canvas 2D"
          );
          this.options.mode = RenderMode.CANVAS_2D;
        }
        break;

      default:
        // Canvas 2D is always available
        break;
    }
  }

  // Initialize cloth with control points
  initializeCloth(
    garmentImage: HTMLImageElement,
    controlPoints: ControlPoint[],
    width: number = 2,
    height: number = 3
  ) {
    this.garmentImage = garmentImage;

    // Create TPS transformation
    this.tps = new ThinPlateSpline(controlPoints);

    // Initialize physics simulation
    const resolution = this.getResolution();
    this.clothSimulation = new ClothSimulation(
      controlPoints,
      width,
      height,
      resolution
    );

    // Initialize renderer-specific cloth
    switch (this.options.mode) {
      case RenderMode.WEBGL:
        this.initializeWebGLCloth(width, height, resolution);
        break;

      case RenderMode.THREEJS:
        this.initializeThreeJSCloth(controlPoints, width, height, resolution);
        break;

      default:
        // Canvas 2D doesn't need special initialization
        break;
    }
  }

  private getResolution(): number {
    switch (this.options.quality) {
      case "low":
        return 20;
      case "medium":
        return 40;
      case "high":
        return 60;
      default:
        return 40;
    }
  }

  private initializeWebGLCloth(
    width: number,
    height: number,
    resolution: number
  ) {
    if (!this.webglRenderer || !this.garmentImage) return;

    const mesh = this.generateClothMesh(width, height, resolution);
    this.webglRenderer.updateMesh(mesh);
    this.webglRenderer.loadTexture(this.garmentImage);
  }

  private initializeThreeJSCloth(
    controlPoints: ControlPoint[],
    width: number,
    height: number,
    resolution: number
  ) {
    if (!this.threeJSRenderer || !this.garmentImage) return;

    this.threeJSRenderer.createClothFromTPS(
      controlPoints,
      this.garmentImage,
      width,
      height,
      resolution
    );
  }

  private generateClothMesh(
    width: number,
    height: number,
    resolution: number
  ): ClothMesh {
    if (!this.clothSimulation) {
      throw new Error("Cloth simulation not initialized");
    }

    const vertices = this.clothSimulation.getVertices();
    const gridSize = resolution + 1;

    // Convert 2D vertices to 3D
    const vertices3D = new Float32Array(vertices.length * 3);
    for (let i = 0; i < vertices.length; i++) {
      const [x, y] = vertices[i];
      vertices3D[i * 3] = x - width / 2;
      vertices3D[i * 3 + 1] = y - height / 2;
      vertices3D[i * 3 + 2] = 0;
    }

    // Generate UVs
    const uvs = new Float32Array(vertices.length * 2);
    for (let y = 0; y <= resolution; y++) {
      for (let x = 0; x <= resolution; x++) {
        const index = y * gridSize + x;
        uvs[index * 2] = x / resolution;
        uvs[index * 2 + 1] = 1 - y / resolution;
      }
    }

    // Generate indices
    const indices: number[] = [];
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const a = y * gridSize + x;
        const b = y * gridSize + x + 1;
        const c = (y + 1) * gridSize + x;
        const d = (y + 1) * gridSize + x + 1;

        indices.push(a, c, b, b, c, d);
      }
    }

    const indicesArray = new Uint16Array(indices);
    const normals = WebGLClothRenderer.calculateNormals(
      vertices3D,
      indicesArray
    );

    return {
      vertices: vertices3D,
      normals,
      uvs,
      indices: indicesArray,
    };
  }

  // Update cloth simulation and rendering
  update() {
    if (!this.clothSimulation) return;

    // Step physics simulation
    if (this.options.enablePhysics) {
      this.clothSimulation.step();

      // Add wind effect
      if (this.options.enableWindEffect) {
        const windForce: [number, number] = [
          Math.sin(Date.now() * 0.001) * 0.002,
          Math.cos(Date.now() * 0.0015) * 0.001,
        ];
        this.clothSimulation.addForce(windForce);
      }
    }

    // Update renderer-specific data
    switch (this.options.mode) {
      case RenderMode.WEBGL:
        this.updateWebGLCloth();
        break;

      case RenderMode.THREEJS:
        this.updateThreeJSCloth();
        break;

      default:
        // Canvas 2D updates happen in render()
        break;
    }
  }

  private updateWebGLCloth() {
    if (!this.webglRenderer || !this.clothSimulation) return;

    const resolution = this.getResolution();
    const mesh = this.generateClothMesh(2, 3, resolution);
    this.webglRenderer.updateMesh(mesh);
  }

  private updateThreeJSCloth() {
    if (!this.threeJSRenderer) return;

    // Three.js renderer handles its own updates
    if (this.options.enableWindEffect) {
      const windForce: [number, number] = [
        Math.sin(Date.now() * 0.001) * 0.02,
        Math.cos(Date.now() * 0.0015) * 0.01,
      ];
      this.threeJSRenderer.addWind(windForce);
    }
  }

  // Render the cloth
  render(transform: number[] = [1, 0, 0, 1, 0, 0]) {
    switch (this.options.mode) {
      case RenderMode.WEBGL:
        this.renderWebGL(transform);
        break;

      case RenderMode.THREEJS:
        this.renderThreeJS();
        break;

      default:
        this.renderCanvas2D(transform);
        break;
    }
  }

  private renderCanvas2D(transform: number[]) {
    if (!this.clothSimulation || !this.garmentImage || !this.tps) return;

    const vertices = this.clothSimulation.getVertices();
    const resolution = this.getResolution();
    const gridSize = resolution + 1;

    this.ctx.save();
    this.ctx.globalAlpha = this.options.opacity;

    // Apply transform
    const [a, b, c, d, e, f] = transform;
    this.ctx.setTransform(a, b, c, d, e, f);

    // Render cloth as textured triangles
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const i1 = y * gridSize + x;
        const i2 = y * gridSize + x + 1;
        const i3 = (y + 1) * gridSize + x;
        const i4 = (y + 1) * gridSize + x + 1;

        if (
          i1 < vertices.length &&
          i2 < vertices.length &&
          i3 < vertices.length &&
          i4 < vertices.length
        ) {
          // Draw two triangles per quad
          this.drawTexturedTriangle(
            [vertices[i1], vertices[i2], vertices[i3]],
            [
              [x / resolution, y / resolution],
              [(x + 1) / resolution, y / resolution],
              [x / resolution, (y + 1) / resolution],
            ]
          );

          this.drawTexturedTriangle(
            [vertices[i2], vertices[i4], vertices[i3]],
            [
              [(x + 1) / resolution, y / resolution],
              [(x + 1) / resolution, (y + 1) / resolution],
              [x / resolution, (y + 1) / resolution],
            ]
          );
        }
      }
    }

    this.ctx.restore();
  }

  private drawTexturedTriangle(
    vertices: [[number, number], [number, number], [number, number]],
    _uvs: [[number, number], [number, number], [number, number]]
  ) {
    console.log("_uvs", _uvs);
    if (!this.garmentImage) return;

    const [v1, v2, v3] = vertices;

    // Simple triangle rendering (could be improved with proper texture mapping)
    this.ctx.beginPath();
    this.ctx.moveTo(v1[0], v1[1]);
    this.ctx.lineTo(v2[0], v2[1]);
    this.ctx.lineTo(v3[0], v3[1]);
    this.ctx.closePath();

    // Create a pattern from the garment image
    const pattern = this.ctx.createPattern(this.garmentImage, "no-repeat");
    if (pattern) {
      this.ctx.fillStyle = pattern;
      this.ctx.fill();
    }
  }

  private renderWebGL(transform: number[]) {
    if (!this.webglRenderer) return;

    // Convert transform to matrices (simplified)
    const modelViewMatrix = new Float32Array([
      transform[0],
      transform[1],
      0,
      0,
      transform[2],
      transform[3],
      0,
      0,
      0,
      0,
      1,
      0,
      transform[4],
      transform[5],
      0,
      1,
    ]);

    const projectionMatrix = new Float32Array([
      2 / this.canvas.width,
      0,
      0,
      0,
      0,
      -2 / this.canvas.height,
      0,
      0,
      0,
      0,
      -1,
      0,
      -1,
      1,
      0,
      1,
    ]);

    const normalMatrix = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

    this.webglRenderer.render(
      modelViewMatrix,
      projectionMatrix,
      normalMatrix,
      [0, 1, 1],
      this.options.opacity
    );
  }

  private renderThreeJS() {
    if (!this.threeJSRenderer) return;
    this.threeJSRenderer.render();
  }

  // Add mouse interaction
  addMouseInteraction(mouseX: number, mouseY: number, strength: number = 0.1) {
    if (!this.clothSimulation) return;

    const normalizedX = mouseX / this.canvas.width;
    const normalizedY = mouseY / this.canvas.height;

    switch (this.options.mode) {
      case RenderMode.THREEJS:
        this.threeJSRenderer?.addMouseInteraction(
          [normalizedX, normalizedY],
          strength
        );
        break;

      default:
        this.clothSimulation.addForce(
          [strength, strength],
          [normalizedX, normalizedY]
        );
        break;
    }
  }

  // Start animation loop
  startAnimation() {
    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      this.update();
      this.render();
    };
    animate();
  }

  // Stop animation loop
  stopAnimation() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  // Update control points dynamically
  updateControlPoints(controlPoints: ControlPoint[]) {
    if (this.clothSimulation) {
      this.clothSimulation.updateControlPoints(controlPoints);
    }

    this.tps = new ThinPlateSpline(controlPoints);
  }

  // Switch rendering mode
  switchRenderMode(mode: RenderMode) {
    this.stopAnimation();
    this.options.mode = mode;
    this.initializeRenderer();

    if (this.garmentImage && this.clothSimulation) {
      // Re-initialize cloth with current settings
      const controlPoints: ControlPoint[] = []; // You'd need to store these
      this.initializeCloth(this.garmentImage, controlPoints);
    }
  }

  // Dispose of resources
  dispose() {
    this.stopAnimation();
    this.webglRenderer?.dispose();
    this.threeJSRenderer?.dispose();
  }
}
