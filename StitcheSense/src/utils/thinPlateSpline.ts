// Thin Plate Spline (TPS) implementation for cloth warping
// This provides realistic cloth deformation based on control points

export interface ControlPoint {
  source: [number, number];
  target: [number, number];
}

export class ThinPlateSpline {
  private sourcePoints: [number, number][] = [];
  private targetPoints: [number, number][] = [];
  private weights: number[][] = [];
  private affineParams: number[] = [];
  private isComputed = false;

  constructor(controlPoints: ControlPoint[]) {
    this.sourcePoints = controlPoints.map((cp) => cp.source);
    this.targetPoints = controlPoints.map((cp) => cp.target);
    this.computeWeights();
  }

  // Radial basis function for TPS
  private rbf(r: number): number {
    return r > 0 ? r * r * Math.log(r) : 0;
  }

  // Compute TPS weights and affine parameters
  private computeWeights() {
    const n = this.sourcePoints.length;
    if (n < 3) {
      console.warn("TPS requires at least 3 control points");
      return;
    }

    // Build the L matrix (n+3 x n+3)
    const L = Array(n + 3)
      .fill(0)
      .map(() => Array(n + 3).fill(0));

    // Fill K matrix (upper-left n x n)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) {
          L[i][j] = 0;
        } else {
          const dx = this.sourcePoints[i][0] - this.sourcePoints[j][0];
          const dy = this.sourcePoints[i][1] - this.sourcePoints[j][1];
          const r = Math.sqrt(dx * dx + dy * dy);
          L[i][j] = this.rbf(r);
        }
      }
    }

    // Fill P matrix (right n x 3 and bottom 3 x n)
    for (let i = 0; i < n; i++) {
      L[i][n] = 1;
      L[i][n + 1] = this.sourcePoints[i][0];
      L[i][n + 2] = this.sourcePoints[i][1];

      L[n][i] = 1;
      L[n + 1][i] = this.sourcePoints[i][0];
      L[n + 2][i] = this.sourcePoints[i][1];
    }

    // Solve for X and Y coordinates separately
    const targetX = [...this.targetPoints.map((p) => p[0]), 0, 0, 0];
    const targetY = [...this.targetPoints.map((p) => p[1]), 0, 0, 0];

    this.weights = [
      this.solveLinearSystem(L, targetX),
      this.solveLinearSystem(L, targetY),
    ];

    this.affineParams = [
      this.weights[0].slice(n),
      this.weights[1].slice(n),
    ].flat();

    this.isComputed = true;
  }

  // Gaussian elimination for solving linear system
  private solveLinearSystem(A: number[][], b: number[]): number[] {
    const n = A.length;
    const augmented = A.map((row, i) => [...row, b[i]]);

    // Forward elimination
    for (let i = 0; i < n; i++) {
      // Find pivot
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(augmented[k][i]) > Math.abs(augmented[maxRow][i])) {
          maxRow = k;
        }
      }

      // Swap rows
      [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

      // Make all rows below this one 0 in current column
      for (let k = i + 1; k < n; k++) {
        const factor = augmented[k][i] / augmented[i][i];
        for (let j = i; j <= n; j++) {
          augmented[k][j] -= factor * augmented[i][j];
        }
      }
    }

    // Back substitution
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = augmented[i][n];
      for (let j = i + 1; j < n; j++) {
        x[i] -= augmented[i][j] * x[j];
      }
      x[i] /= augmented[i][i];
    }

    return x;
  }

  // Transform a point using the computed TPS
  transform(point: [number, number]): [number, number] {
    if (!this.isComputed) {
      return point;
    }

    const [x, y] = point;
    const n = this.sourcePoints.length;

    let newX =
      this.affineParams[0] +
      this.affineParams[1] * x +
      this.affineParams[2] * y;
    let newY =
      this.affineParams[3] +
      this.affineParams[4] * x +
      this.affineParams[5] * y;

    // Add radial basis function contributions
    for (let i = 0; i < n; i++) {
      const dx = x - this.sourcePoints[i][0];
      const dy = y - this.sourcePoints[i][1];
      const r = Math.sqrt(dx * dx + dy * dy);
      const rbfValue = this.rbf(r);

      newX += this.weights[0][i] * rbfValue;
      newY += this.weights[1][i] * rbfValue;
    }

    return [newX, newY];
  }

  // Generate a deformed mesh for cloth simulation
  generateDeformedMesh(
    width: number,
    height: number,
    resolution: number = 20
  ): {
    vertices: [number, number][];
    faces: [number, number, number][];
    originalVertices: [number, number][];
  } {
    const vertices: [number, number][] = [];
    const originalVertices: [number, number][] = [];
    const faces: [number, number, number][] = [];

    // Generate grid vertices
    for (let y = 0; y <= resolution; y++) {
      for (let x = 0; x <= resolution; x++) {
        const originalX = (x / resolution) * width;
        const originalY = (y / resolution) * height;
        const original: [number, number] = [originalX, originalY];

        originalVertices.push(original);
        vertices.push(this.transform(original));
      }
    }

    // Generate faces (triangles)
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const i = y * (resolution + 1) + x;
        const topLeft = i;
        const topRight = i + 1;
        const bottomLeft = i + (resolution + 1);
        const bottomRight = i + (resolution + 1) + 1;

        // Two triangles per quad
        faces.push([topLeft, bottomLeft, topRight]);
        faces.push([topRight, bottomLeft, bottomRight]);
      }
    }

    return { vertices, faces, originalVertices };
  }
}

// Cloth physics simulation using TPS
export class ClothSimulation {
  private tps: ThinPlateSpline;
  private vertices: [number, number][] = [];
  private originalVertices: [number, number][] = [];
  private forces: [number, number][] = [];
  private damping = 0.98;
  private stiffness = 0.1;

  constructor(
    controlPoints: ControlPoint[],
    width: number,
    height: number,
    resolution: number = 20
  ) {
    this.tps = new ThinPlateSpline(controlPoints);
    const mesh = this.tps.generateDeformedMesh(width, height, resolution);
    this.vertices = mesh.vertices;
    this.originalVertices = mesh.originalVertices;
    this.forces = this.vertices.map(() => [0, 0]);
  }

  // Add wind or gravity effects
  addForce(force: [number, number], position?: [number, number]) {
    if (position) {
      // Apply force to nearest vertex
      let nearestIndex = 0;
      let minDistance = Infinity;

      this.vertices.forEach((vertex, index) => {
        const dx = vertex[0] - position[0];
        const dy = vertex[1] - position[1];
        const distance = dx * dx + dy * dy;
        if (distance < minDistance) {
          minDistance = distance;
          nearestIndex = index;
        }
      });

      this.forces[nearestIndex][0] += force[0];
      this.forces[nearestIndex][1] += force[1];
    } else {
      // Apply to all vertices
      this.forces.forEach((f) => {
        f[0] += force[0];
        f[1] += force[1];
      });
    }
  }

  // Simulate one physics step
  step() {
    // Apply forces and damping
    for (let i = 0; i < this.vertices.length; i++) {
      this.vertices[i][0] += this.forces[i][0];
      this.vertices[i][1] += this.forces[i][1];

      // Apply damping
      this.forces[i][0] *= this.damping;
      this.forces[i][1] *= this.damping;

      // Spring back to original position (cloth tension)
      const dx = this.originalVertices[i][0] - this.vertices[i][0];
      const dy = this.originalVertices[i][1] - this.vertices[i][1];

      this.forces[i][0] += dx * this.stiffness;
      this.forces[i][1] += dy * this.stiffness;
    }
  }

  getVertices(): [number, number][] {
    return this.vertices;
  }

  // Update control points and recompute TPS
  updateControlPoints(controlPoints: ControlPoint[]) {
    this.tps = new ThinPlateSpline(controlPoints);
    const mesh = this.tps.generateDeformedMesh(
      Math.max(...this.originalVertices.map((v) => v[0])),
      Math.max(...this.originalVertices.map((v) => v[1])),
      Math.sqrt(this.vertices.length) - 1
    );
    this.originalVertices = mesh.originalVertices;
  }
}
