// perspectiveClothRenderer.ts - Combines perspective transform with TPS for hybrid garment fitting
import PerspT from "perspective-transform";
import { ThinPlateSpline, type ControlPoint } from "./thinPlateSpline";

export interface PerspectiveQuad {
  topLeft: [number, number];
  topRight: [number, number];
  bottomLeft: [number, number];
  bottomRight: [number, number];
}

export class PerspectiveClothRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tps: ThinPlateSpline | null = null;
  private perspectiveTransform: ReturnType<typeof PerspT> | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  /**
   * Initialize with perspective correction + TPS deformation
   * @param garmentQuad - The 4 corners of the garment in image space
   * @param targetQuad - The 4 corners where garment should appear in video space
   * @param controlPoints - Additional control points for TPS deformation
   */
  initializePerspectiveCloth(
    garmentQuad: PerspectiveQuad,
    targetQuad: PerspectiveQuad,
    controlPoints: ControlPoint[] = []
  ) {
    // Step 1: Set up perspective transform for geometric correction
    this.perspectiveTransform = PerspT(
      [
        garmentQuad.topLeft[0],
        garmentQuad.topLeft[1],
        garmentQuad.topRight[0],
        garmentQuad.topRight[1],
        garmentQuad.bottomRight[0],
        garmentQuad.bottomRight[1],
        garmentQuad.bottomLeft[0],
        garmentQuad.bottomLeft[1],
      ],
      [
        targetQuad.topLeft[0],
        targetQuad.topLeft[1],
        targetQuad.topRight[0],
        targetQuad.topRight[1],
        targetQuad.bottomRight[0],
        targetQuad.bottomRight[1],
        targetQuad.bottomLeft[0],
        targetQuad.bottomLeft[1],
      ]
    );

    // Step 2: Set up TPS for organic deformation
    if (controlPoints.length >= 3) {
      this.tps = new ThinPlateSpline(controlPoints);
    }

    console.log("Perspective + TPS cloth renderer initialized");
  }

  /**
   * Transform a point through perspective + TPS pipeline
   */
  transformPoint(x: number, y: number): [number, number] {
    let result: [number, number] = [x, y];

    // Step 1: Apply perspective transform
    if (this.perspectiveTransform) {
      const perspectiveResult = this.perspectiveTransform.transform(x, y);
      result = [perspectiveResult[0], perspectiveResult[1]];
    }

    // Step 2: Apply TPS deformation
    if (this.tps) {
      result = this.tps.transform(result);
    }

    return result;
  }

  /**
   * Render garment with perspective + TPS transformation
   */
  renderGarment(
    garmentImage: HTMLImageElement,
    opacity: number = 0.8,
    quality: "low" | "medium" | "high" = "medium"
  ) {
    if (!this.perspectiveTransform && !this.tps) {
      console.warn("No transforms initialized");
      return;
    }

    const { width, height } = this.canvas;
    this.ctx.clearRect(0, 0, width, height);
    this.ctx.globalAlpha = opacity;

    // Determine sampling density based on quality
    const stepSize = quality === "high" ? 2 : quality === "medium" ? 4 : 8;

    // Create transformed mesh
    const imageData = this.ctx.createImageData(width, height);
    const data = imageData.data;

    // Sample the garment image and transform each point
    for (let y = 0; y < garmentImage.naturalHeight; y += stepSize) {
      for (let x = 0; x < garmentImage.naturalWidth; x += stepSize) {
        const [transformedX, transformedY] = this.transformPoint(x, y);

        // Check bounds
        if (
          transformedX >= 0 &&
          transformedX < width &&
          transformedY >= 0 &&
          transformedY < height
        ) {
          // Sample color from source image
          const sourceCanvas = document.createElement("canvas");
          const sourceCtx = sourceCanvas.getContext("2d")!;
          sourceCanvas.width = garmentImage.naturalWidth;
          sourceCanvas.height = garmentImage.naturalHeight;
          sourceCtx.drawImage(garmentImage, 0, 0);

          const sourceData = sourceCtx.getImageData(
            0,
            0,
            garmentImage.naturalWidth,
            garmentImage.naturalHeight
          );

          const sourceIndex = (y * garmentImage.naturalWidth + x) * 4;
          const targetIndex =
            (Math.floor(transformedY) * width + Math.floor(transformedX)) * 4;

          if (
            sourceIndex < sourceData.data.length &&
            targetIndex < data.length
          ) {
            data[targetIndex] = sourceData.data[sourceIndex]; // R
            data[targetIndex + 1] = sourceData.data[sourceIndex + 1]; // G
            data[targetIndex + 2] = sourceData.data[sourceIndex + 2]; // B
            data[targetIndex + 3] = sourceData.data[sourceIndex + 3]; // A
          }
        }
      }
    }

    this.ctx.putImageData(imageData, 0, 0);
    this.ctx.globalAlpha = 1.0;
  }

  /**
   * Update control points for real-time TPS adjustment
   */
  updateControlPoints(controlPoints: ControlPoint[]) {
    if (controlPoints.length >= 3) {
      this.tps = new ThinPlateSpline(controlPoints);
    }
  }

  /**
   * Update perspective quad for real-time geometric adjustment
   */
  updatePerspectiveQuad(
    garmentQuad: PerspectiveQuad,
    targetQuad: PerspectiveQuad
  ) {
    this.perspectiveTransform = PerspT(
      [
        garmentQuad.topLeft[0],
        garmentQuad.topLeft[1],
        garmentQuad.topRight[0],
        garmentQuad.topRight[1],
        garmentQuad.bottomRight[0],
        garmentQuad.bottomRight[1],
        garmentQuad.bottomLeft[0],
        garmentQuad.bottomLeft[1],
      ],
      [
        targetQuad.topLeft[0],
        targetQuad.topLeft[1],
        targetQuad.topRight[0],
        targetQuad.topRight[1],
        targetQuad.bottomRight[0],
        targetQuad.bottomRight[1],
        targetQuad.bottomLeft[0],
        targetQuad.bottomLeft[1],
      ]
    );
  }

  /**
   * Create perspective quad from pose landmarks
   */
  static createQuadFromPose(
    leftShoulder: [number, number],
    rightShoulder: [number, number],
    leftHip?: [number, number],
    rightHip?: [number, number],
    padding: number = 20
  ): PerspectiveQuad {
    // Use hips if available, otherwise estimate based on shoulders
    const lHip = leftHip || [leftShoulder[0], leftShoulder[1] + 200];
    const rHip = rightHip || [rightShoulder[0], rightShoulder[1] + 200];

    return {
      topLeft: [leftShoulder[0] - padding, leftShoulder[1] - padding],
      topRight: [rightShoulder[0] + padding, rightShoulder[1] - padding],
      bottomLeft: [lHip[0] - padding, lHip[1] + padding],
      bottomRight: [rHip[0] + padding, rHip[1] + padding],
    };
  }

  dispose() {
    this.tps = null;
    this.perspectiveTransform = null;
  }
}
