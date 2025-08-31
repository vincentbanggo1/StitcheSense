/**
 * Dynamic Anchor Detection System
 * Automatically detects garment landmarks instead of using manual coordinates
 */

export interface DetectedAnchors {
  leftShoulder: [number, number];
  rightShoulder: [number, number];
  leftHip: [number, number];
  rightHip: [number, number];
  neckline?: [number, number];
  waistline?: [number, number];
  confidence: number;
}

export interface GarmentAnalysis {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  silhouette: "dress" | "top" | "gown" | "unknown";
  shoulderWidth: number;
  torsoLength: number;
}

/**
 * Analyzes garment image to detect its basic properties
 */
export async function analyzeGarmentImage(
  img: HTMLImageElement
): Promise<GarmentAnalysis> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;

  // Find the bounding box of non-transparent pixels
  let minX = canvas.width,
    maxX = 0;
  let minY = canvas.height,
    maxY = 0;

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const alpha = pixels[(y * canvas.width + x) * 4 + 3];
      if (alpha > 50) {
        // Not transparent
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const centerX = minX + width / 2;
  const centerY = minY + height / 2;

  // Estimate garment type based on proportions
  const aspectRatio = height / width;
  let silhouette: GarmentAnalysis["silhouette"] = "unknown";
  if (aspectRatio > 2) silhouette = "dress";
  else if (aspectRatio > 1.5) silhouette = "gown";
  else silhouette = "top";

  return {
    width,
    height,
    centerX,
    centerY,
    silhouette,
    shoulderWidth: width * 0.8, // Estimate shoulder width
    torsoLength: height * 0.6, // Estimate torso length
  };
}

/**
 * Detects edge pixels to find garment outline
 */
function detectGarmentEdges(imageData: ImageData): { x: number; y: number }[] {
  const edges: { x: number; y: number }[] = [];
  const pixels = imageData.data;
  const width = imageData.width;
  const height = imageData.height;

  // Simple edge detection - look for alpha transitions
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const centerAlpha = pixels[(y * width + x) * 4 + 3];

      if (centerAlpha > 50) {
        // Check if this is an edge pixel (has transparent neighbors)
        const neighbors = [
          pixels[((y - 1) * width + x) * 4 + 3], // top
          pixels[((y + 1) * width + x) * 4 + 3], // bottom
          pixels[(y * width + (x - 1)) * 4 + 3], // left
          pixels[(y * width + (x + 1)) * 4 + 3], // right
        ];

        const hasTransparentNeighbor = neighbors.some((alpha) => alpha < 50);
        if (hasTransparentNeighbor) {
          edges.push({ x, y });
        }
      }
    }
  }

  return edges;
}

/**
 * Automatically detects anchor points on a garment image
 */
export async function detectDynamicAnchors(
  img: HTMLImageElement
): Promise<DetectedAnchors> {
  const analysis = await analyzeGarmentImage(img);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const edges = detectGarmentEdges(imageData);

  // Find topmost points (shoulders/neckline area)
  const topRegion = edges.filter((p) => p.y < analysis.centerY * 0.3);
  topRegion.sort((a, b) => a.y - b.y);

  // Find shoulder points - look for widest points in upper region
  const shoulderRegion = edges.filter(
    (p) => p.y > analysis.centerY * 0.1 && p.y < analysis.centerY * 0.4
  );

  // Group by Y coordinate to find shoulder line
  const shoulderYGroups: { [y: number]: { x: number; y: number }[] } = {};
  shoulderRegion.forEach((p) => {
    const yBucket = Math.floor(p.y / 5) * 5; // Group by 5-pixel buckets
    if (!shoulderYGroups[yBucket]) shoulderYGroups[yBucket] = [];
    shoulderYGroups[yBucket].push(p);
  });

  // Find the Y level with maximum width (shoulder line)
  let maxWidth = 0;
  let shoulderY = analysis.centerY * 0.2;

  Object.entries(shoulderYGroups).forEach(([yStr, points]) => {
    const y = parseInt(yStr);
    const xs = points.map((p) => p.x).sort((a, b) => a - b);
    const width = xs[xs.length - 1] - xs[0];

    if (width > maxWidth) {
      maxWidth = width;
      shoulderY = y;
    }
  });

  // Find leftmost and rightmost points at shoulder Y level
  const shoulderLinePoints = shoulderRegion.filter(
    (p) => Math.abs(p.y - shoulderY) < 10
  );
  shoulderLinePoints.sort((a, b) => a.x - b.x);

  const leftShoulder: [number, number] =
    shoulderLinePoints.length > 0
      ? [shoulderLinePoints[0].x, shoulderY]
      : [analysis.centerX - analysis.shoulderWidth * 0.4, shoulderY];

  const rightShoulder: [number, number] =
    shoulderLinePoints.length > 0
      ? [shoulderLinePoints[shoulderLinePoints.length - 1].x, shoulderY]
      : [analysis.centerX + analysis.shoulderWidth * 0.4, shoulderY];

  // Find hip/waist points - look for narrowing in middle region
  const midRegion = edges.filter(
    (p) => p.y > analysis.centerY * 0.4 && p.y < analysis.centerY * 0.8
  );

  // Find the narrowest point (waist)
  const waistYGroups: { [y: number]: { x: number; y: number }[] } = {};
  midRegion.forEach((p) => {
    const yBucket = Math.floor(p.y / 10) * 10;
    if (!waistYGroups[yBucket]) waistYGroups[yBucket] = [];
    waistYGroups[yBucket].push(p);
  });

  let minWidth = Infinity;
  let waistY = analysis.centerY * 0.6;

  Object.entries(waistYGroups).forEach(([yStr, points]) => {
    const y = parseInt(yStr);
    const xs = points.map((p) => p.x).sort((a, b) => a - b);
    if (xs.length > 1) {
      const width = xs[xs.length - 1] - xs[0];
      if (width < minWidth && width > analysis.width * 0.3) {
        minWidth = width;
        waistY = y;
      }
    }
  });

  // Find hip points at waist level
  const waistLinePoints = midRegion.filter((p) => Math.abs(p.y - waistY) < 15);
  waistLinePoints.sort((a, b) => a.x - b.x);

  const leftHip: [number, number] =
    waistLinePoints.length > 0
      ? [waistLinePoints[0].x, waistY]
      : [analysis.centerX - analysis.width * 0.3, waistY];

  const rightHip: [number, number] =
    waistLinePoints.length > 0
      ? [waistLinePoints[waistLinePoints.length - 1].x, waistY]
      : [analysis.centerX + analysis.width * 0.3, waistY];

  // Calculate confidence based on how well we detected features
  const shoulderDistance = Math.abs(rightShoulder[0] - leftShoulder[0]);
  const expectedShoulderWidth = analysis.shoulderWidth;
  const shoulderConfidence = Math.min(
    1,
    shoulderDistance / (expectedShoulderWidth * 0.5)
  );

  const hipDistance = Math.abs(rightHip[0] - leftHip[0]);
  const hipConfidence = Math.min(1, hipDistance / (analysis.width * 0.2));

  const confidence = (shoulderConfidence + hipConfidence) / 2;

  return {
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    neckline: [analysis.centerX, shoulderY - 20],
    waistline: [analysis.centerX, waistY],
    confidence,
  };
}

/**
 * Generates anchor points based on garment type and proportions
 */
export function generateAnchorsFromGarmentType(
  analysis: GarmentAnalysis
): DetectedAnchors {
  const { centerX, centerY, width, silhouette } = analysis;

  let shoulderY: number;
  let hipY: number;
  let shoulderWidth: number;
  let hipWidth: number;

  switch (silhouette) {
    case "dress":
    case "gown":
      shoulderY = centerY * 0.15; // Higher shoulders for dresses
      hipY = centerY * 0.6; // Lower hips
      shoulderWidth = width * 0.6;
      hipWidth = width * 0.4;
      break;
    case "top":
      shoulderY = centerY * 0.2; // Lower shoulders for tops
      hipY = centerY * 0.8; // Much lower hips (waist)
      shoulderWidth = width * 0.7;
      hipWidth = width * 0.5;
      break;
    default:
      shoulderY = centerY * 0.2;
      hipY = centerY * 0.6;
      shoulderWidth = width * 0.6;
      hipWidth = width * 0.4;
  }

  return {
    leftShoulder: [centerX - shoulderWidth / 2, shoulderY],
    rightShoulder: [centerX + shoulderWidth / 2, shoulderY],
    leftHip: [centerX - hipWidth / 2, hipY],
    rightHip: [centerX + hipWidth / 2, hipY],
    confidence: 0.8, // Good confidence for type-based anchors
  };
}
