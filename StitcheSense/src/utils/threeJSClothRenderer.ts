// Three.js integration for advanced 3D cloth rendering and compositing
import * as THREE from "three";
import { ClothSimulation, type ControlPoint } from "./thinPlateSpline";

export interface ClothMaterial {
  texture?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  opacity?: number;
}

export class ThreeJSClothRenderer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clothMesh: THREE.Mesh | null = null;
  private clothGeometry: THREE.BufferGeometry | null = null;
  private clothMaterial: THREE.Material | null = null;
  private clothSimulation: ClothSimulation | null = null;
  private animationId: number | null = null;

  // Lighting setup
  private ambientLight: THREE.AmbientLight;
  private directionalLight: THREE.DirectionalLight;
  private pointLight: THREE.PointLight;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    // Initialize Three.js
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });

    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Setup lighting
    this.ambientLight = new THREE.AmbientLight(0x404040, 0.4);
    this.scene.add(this.ambientLight);

    this.directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    this.directionalLight.position.set(5, 5, 5);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.scene.add(this.directionalLight);

    this.pointLight = new THREE.PointLight(0xffffff, 0.5, 100);
    this.pointLight.position.set(0, 5, 0);
    this.scene.add(this.pointLight);

    // Position camera
    this.camera.position.z = 5;
  }

  // Create cloth geometry from TPS deformation
  createClothFromTPS(
    controlPoints: ControlPoint[],
    garmentTexture: HTMLImageElement,
    width: number = 2,
    height: number = 3,
    resolution: number = 50
  ) {
    // Create cloth simulation
    this.clothSimulation = new ClothSimulation(
      controlPoints,
      width,
      height,
      resolution
    );

    // Create geometry
    this.clothGeometry = new THREE.BufferGeometry();

    // Generate vertices, UVs, and indices
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const gridWidth = resolution + 1;

    // Create vertices and UVs
    for (let y = 0; y <= resolution; y++) {
      for (let x = 0; x <= resolution; x++) {
        const u = x / resolution;
        const v = y / resolution;

        // Get deformed position from TPS
        const simulationVertices = this.clothSimulation.getVertices();
        const vertexIndex = y * gridWidth + x;

        if (vertexIndex < simulationVertices.length) {
          const [posX, posY] = simulationVertices[vertexIndex];
          vertices.push(posX - width / 2, posY - height / 2, 0); // Center the cloth
        } else {
          vertices.push(u * width - width / 2, v * height - height / 2, 0);
        }

        uvs.push(u, 1 - v); // Flip V coordinate for Three.js
      }
    }

    // Create faces
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const a = y * gridWidth + x;
        const b = y * gridWidth + x + 1;
        const c = (y + 1) * gridWidth + x;
        const d = (y + 1) * gridWidth + x + 1;

        // Two triangles per quad
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // Set geometry attributes
    this.clothGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );
    this.clothGeometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(uvs, 2)
    );
    this.clothGeometry.setIndex(indices);
    this.clothGeometry.computeVertexNormals();

    // Create material
    const textureLoader = new THREE.TextureLoader();
    const texture = textureLoader.load(garmentTexture.src);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    this.clothMaterial = new THREE.MeshPhysicalMaterial({
      map: texture,
      transparent: true,
      opacity: 0.9,
      roughness: 0.8,
      metalness: 0.1,
      clearcoat: 0.1,
      side: THREE.DoubleSide,
    });

    // Create mesh
    this.clothMesh = new THREE.Mesh(this.clothGeometry, this.clothMaterial);
    this.clothMesh.castShadow = true;
    this.clothMesh.receiveShadow = true;
    this.scene.add(this.clothMesh);
  }

  // Update cloth physics and geometry
  updateCloth() {
    if (!this.clothSimulation || !this.clothGeometry) return;

    // Step physics simulation
    this.clothSimulation.step();

    // Update geometry vertices
    const vertices = this.clothSimulation.getVertices();
    const positions = this.clothGeometry.getAttribute(
      "position"
    ) as THREE.BufferAttribute;

    for (let i = 0; i < vertices.length; i++) {
      const [x, y] = vertices[i];
      positions.setXYZ(i, x - 1, y - 1.5, Math.sin(x * 2 + y * 2) * 0.1); // Add some wave motion
    }

    positions.needsUpdate = true;
    this.clothGeometry.computeVertexNormals();
  }

  // Add wind effect to cloth
  addWind(force: [number, number]) {
    if (this.clothSimulation) {
      this.clothSimulation.addForce(force);
    }
  }

  // Add gravity effect
  addGravity(strength: number = 0.01) {
    if (this.clothSimulation) {
      this.clothSimulation.addForce([0, -strength]);
    }
  }

  // Add mouse interaction
  addMouseInteraction(mousePosition: [number, number], strength: number = 0.1) {
    if (this.clothSimulation) {
      this.clothSimulation.addForce([strength, strength], mousePosition);
    }
  }

  // Update camera position and rotation
  updateCamera(position: THREE.Vector3, lookAt: THREE.Vector3) {
    this.camera.position.copy(position);
    this.camera.lookAt(lookAt);
  }

  // Update lighting
  updateLighting(direction: THREE.Vector3, intensity: number = 0.8) {
    this.directionalLight.position.copy(direction);
    this.directionalLight.intensity = intensity;
  }

  // Render the scene
  render() {
    this.updateCloth();
    this.renderer.render(this.scene, this.camera);
  }

  // Start animation loop
  startAnimation() {
    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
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

  // Resize renderer
  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  // Add environment mapping for realistic reflections
  addEnvironmentMap(envMapUrl: string) {
    const loader = new THREE.CubeTextureLoader();
    const envMap = loader.load([
      envMapUrl,
      envMapUrl,
      envMapUrl,
      envMapUrl,
      envMapUrl,
      envMapUrl,
    ]);

    this.scene.environment = envMap;
    if (this.clothMaterial && "envMap" in this.clothMaterial) {
      this.clothMaterial.envMap = envMap;
      (this.clothMaterial as any).envMapIntensity = 0.5;
    }
  }

  // Add cloth collision with body
  addBodyCollision(bodyMesh: THREE.Mesh) {
    // Simplified collision detection
    if (!this.clothMesh || !this.clothSimulation) return;

    const clothPositions = this.clothGeometry?.getAttribute(
      "position"
    ) as THREE.BufferAttribute;
    // TODO: Implement collision detection between cloth and body mesh
    // This would involve checking cloth vertices against body geometry

    // Check for intersections and push cloth vertices away
    for (let i = 0; i < clothPositions.count; i++) {
      const clothVertex = new THREE.Vector3();
      clothVertex.fromBufferAttribute(clothPositions, i);

      // Transform to world space
      this.clothMesh.localToWorld(clothVertex);

      // Simple sphere collision (could be made more sophisticated)
      const bodyCenter = new THREE.Vector3();
      bodyMesh.getWorldPosition(bodyCenter);

      const distance = clothVertex.distanceTo(bodyCenter);
      const collisionRadius = 0.5; // Adjust based on body size

      if (distance < collisionRadius) {
        const pushDirection = clothVertex.clone().sub(bodyCenter).normalize();
        clothVertex.add(
          pushDirection.multiplyScalar(collisionRadius - distance)
        );

        // Update cloth vertex position
        this.clothMesh.worldToLocal(clothVertex);
        clothPositions.setXYZ(i, clothVertex.x, clothVertex.y, clothVertex.z);
      }
    }

    clothPositions.needsUpdate = true;
  }

  // Export cloth as texture for compositing with 2D canvas
  exportAsTexture(width: number, height: number): HTMLCanvasElement {
    const renderTarget = new THREE.WebGLRenderTarget(width, height);
    this.renderer.setRenderTarget(renderTarget);
    this.renderer.render(this.scene, this.camera);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      const pixels = new Uint8Array(width * height * 4);
      this.renderer.readRenderTargetPixels(
        renderTarget,
        0,
        0,
        width,
        height,
        pixels
      );

      const imageData = ctx.createImageData(width, height);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
    }

    this.renderer.setRenderTarget(null);
    return canvas;
  }

  // Dispose of resources
  dispose() {
    this.stopAnimation();

    if (this.clothGeometry) {
      this.clothGeometry.dispose();
    }

    if (this.clothMaterial) {
      this.clothMaterial.dispose();
    }

    this.renderer.dispose();
  }
}
