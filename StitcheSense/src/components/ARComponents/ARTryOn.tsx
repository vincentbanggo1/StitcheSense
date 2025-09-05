// TryOn.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import GarmentOverlay3D from "./GarmentOverlay3D";
import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-webgl";
import * as posedetection from "@tensorflow-models/pose-detection";
import * as bodySegmentation from "@tensorflow-models/body-segmentation";
import { mat2d } from "gl-matrix";
import {
  detectDynamicAnchors,
  generateAnchorsFromGarmentType,
  analyzeGarmentImage,
} from "../../utils/dynamicAnchors";
import { DepthEstimator } from "../../utils/depthEstimation";
import { Garment3DGenerator, type GarmentMesh } from "../../utils/garment3D";
import {
  CompositeClothRenderer,
  RenderMode,
} from "../../utils/compositeClothRenderer";
import { type ControlPoint } from "../../utils/thinPlateSpline";
import { GownMovementSync, type MovementData } from "../../utils/movementSync";
// Perspective transform available: import { PerspectiveClothRenderer, type PerspectiveQuad } from "../../utils/perspectiveClothRenderer";

const VIDEO_W = 680;
const VIDEO_H = 880;

type Anchors = Record<string, number[]> & {
  leftShoulder: number[];
  rightShoulder: number[];
};

export default function TryOn({
  garment,
}: {
  garment: {
    image: string;
    anchors: Anchors;
  };
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [calibrate, setCalibrate] = useState(false);
  const [debugPose, setDebugPose] = useState(true);
  const [showBodyParts, setShowBodyParts] = useState(false);
  const [useDynamicAnchors, setUseDynamicAnchors] = useState(true);
  const [dynamicAnchorsLoading, setDynamicAnchorsLoading] = useState(false);
  const [enable3D, setEnable3D] = useState(true);
  const [use3DMesh, setUse3DMesh] = useState(false);
  const [useAdvancedCloth, setUseAdvancedCloth] = useState(true);
  const [clothRenderMode, setClothRenderMode] = useState<RenderMode>(
    RenderMode.THREEJS
  );
  const [enableClothPhysics, setEnableClothPhysics] = useState(true);
  const [enableWindEffect, setEnableWindEffect] = useState(true);
  const [enableMovementSync, setEnableMovementSync] = useState(true); // NEW: Movement synchronization
  const [useR3FOverlay, setUseR3FOverlay] = useState(false); // Enable R3F overlay by default for testing
  const [currentMovement, setCurrentMovement] = useState<MovementData>({
    type: "static",
    intensity: 0,
    direction: [0, 0],
    speed: 0,
    timestamp: Date.now(),
  });
  const garmentImgRef = useRef<HTMLImageElement>(new Image());
  const detectorRef = useRef<posedetection.PoseDetector | null>(null);
  const segmenterRef = useRef<bodySegmentation.BodySegmenter | null>(null);
  const depthEstimatorRef = useRef<DepthEstimator>(new DepthEstimator());
  const garment3DRef = useRef<Garment3DGenerator>(new Garment3DGenerator());
  const garmentMeshRef = useRef<GarmentMesh | null>(null);
  const clothRendererRef = useRef<CompositeClothRenderer | null>(null);
  const clothCanvasRef = useRef<HTMLCanvasElement>(null);
  const movementSyncRef = useRef<GownMovementSync>(new GownMovementSync()); // NEW: Movement tracker
  const rafIdRef = useRef<number | null>(null);
  // Realtime helpers
  const frameCountRef = useRef(0);
  const lastMaskRef = useRef<CanvasImageSource | null>(null);
  const lastBodyPartsRef = useRef<ImageData | null>(null);
  const emaRef = useRef<Record<string, [number, number]>>({});
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const occlusionMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [occlusionEnabled, setOcclusionEnabled] = useState(true);
  // Editable anchors based on incoming garment
  const [editAnchors, setEditAnchors] = useState<Anchors>(garment.anchors);
  useEffect(() => {
    setEditAnchors(garment.anchors);
  }, [garment.image, garment.anchors]);
  // Keep a ref of anchors to avoid rAF loop re-init on every drag
  const anchorsRef = useRef<Anchors>(garment.anchors);
  useEffect(() => {
    anchorsRef.current = editAnchors;
  }, [editAnchors]);
  // Current affine matrix used for garment (for calibration overlay mapping)
  const currentMatrixRef = useRef<
    [number, number, number, number, number, number]
  >([1, 0, 0, 1, 0, 0]);
  // Calibrate ref to avoid re-creating the loop
  const calibrateRef = useRef(calibrate);
  useEffect(() => {
    calibrateRef.current = calibrate;
  }, [calibrate]);
  const debugRef = useRef(debugPose);
  useEffect(() => {
    debugRef.current = debugPose;
  }, [debugPose]);
  const showBodyPartsRef = useRef(showBodyParts);
  useEffect(() => {
    showBodyPartsRef.current = showBodyParts;
  }, [showBodyParts]);

  // FPS meter
  const fpsRef = useRef(0);
  const lastTsRef = useRef<number>(performance.now());

  // Affine helpers
  const applyAffine = (
    m: [number, number, number, number, number, number],
    p: [number, number]
  ): [number, number] => {
    const [a, b, c, d, e, f] = m;
    return [a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f];
  };
  const invertAffine = (
    m: [number, number, number, number, number, number]
  ): [number, number, number, number, number, number] | null => {
    const [a, b, c, d, e, f] = m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-6) return null;
    const ia = d / det;
    const ib = -b / det;
    const ic = -c / det;
    const id = a / det;
    const ie = (c * f - d * e) / det;
    const iff = (b * e - a * f) / det;
    return [ia, ib, ic, id, ie, iff];
  };
  // Main render loop (stabilized with useCallback)
  const loop = useCallback(() => {
    const v = videoRef.current!;
    const ctx = canvasRef.current!.getContext("2d")!;
    const detector = detectorRef.current!;
    const segmenter = segmenterRef.current!;
    const gimg = garmentImgRef.current;

    const render = async () => {
      if (!v || !ctx || !detector) {
        rafIdRef.current = requestAnimationFrame(render);
        return;
      }

      // 1) Pose
      const poses = await detector.estimatePoses(v, { flipHorizontal: true });
      const pose = poses?.[0];

      // 2) Segmentation mask (throttled)
      let mask: CanvasImageSource | null = lastMaskRef.current;
      let bodyParts: ImageData | null = lastBodyPartsRef.current;
      try {
        if (segmenter && frameCountRef.current % 3 === 0) {
          const seg = await segmenter.segmentPeople(v);
          const first = seg?.[0] as unknown as
            | { mask?: { toCanvasImageSource?: () => CanvasImageSource } }
            | undefined;
          mask = first?.mask?.toCanvasImageSource?.() ?? null;
          lastMaskRef.current = mask;

          // Get body part segmentation for colorful overlay
          if (showBodyPartsRef.current) {
            try {
              // BodyPix segmentPersonParts returns colored part segmentation
              const extendedSegmenter = segmenter as unknown as {
                segmentPersonParts?: (
                  input: HTMLVideoElement
                ) => Promise<ImageData>;
              };
              if (extendedSegmenter.segmentPersonParts) {
                const partSeg = await extendedSegmenter.segmentPersonParts(v);
                if (partSeg?.data) {
                  bodyParts = partSeg;
                  lastBodyPartsRef.current = bodyParts;
                }
              }
            } catch {
              // fallback if segmentPersonParts not available
            }
          }
        }
      } catch {
        // keep last good mask/bodyParts
      }

      // 3) Draw mirrored camera
      ctx.clearRect(0, 0, VIDEO_W, VIDEO_H);
      ctx.save();
      ctx.translate(VIDEO_W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, 0, 0, VIDEO_W, VIDEO_H);
      ctx.restore();

      if (pose?.keypoints) {
        // NEW: Process movement synchronization
        if (enableMovementSync && movementSyncRef.current) {
          // Connect movement tracker to cloth renderer
          if (clothRendererRef.current) {
            movementSyncRef.current.setClothRenderer(clothRendererRef.current);
          }

          // Process pose for movement tracking
          const movement = movementSyncRef.current.processPose(pose.keypoints);
          setCurrentMovement(movement);

          // Log movement for debugging
          if (frameCountRef.current % 30 === 0) {
            console.log(
              `Movement: ${movement.type} (${movement.intensity.toFixed(
                2
              )}) Speed: ${movement.speed.toFixed(1)}`
            );
          }
        }

        // update FPS
        const now = performance.now();
        const dt = Math.max(1, now - lastTsRef.current);
        const inst = 1000 / dt;
        fpsRef.current = 0.2 * inst + 0.8 * fpsRef.current;
        lastTsRef.current = now;

        // EMA smoothing for stability
        const alpha = 0.35;
        const smooth = (key: string, xy: [number, number] | null) => {
          if (!xy) return null;
          const prev = emaRef.current[key];
          const next: [number, number] = prev
            ? [
                alpha * xy[0] + (1 - alpha) * prev[0],
                alpha * xy[1] + (1 - alpha) * prev[1],
              ]
            : xy;
          emaRef.current[key] = next;
          return next;
        };

        const get = (needle: string) => {
          const kp = pose.keypoints.find((k) =>
            k.name?.toLowerCase().includes(needle)
          );
          return kp ? ([kp.x, kp.y] as [number, number]) : null;
        };
        const lShoulder = smooth("ls", get("left_shoulder"));
        const rShoulder = smooth("rs", get("right_shoulder"));
        const lHip = smooth("lh", get("left_hip"));
        const rHip = smooth("rh", get("right_hip"));

        if (lShoulder && rShoulder) {
          // Anchor to pixel converter (normalized or different-base scaling)
          const toPx = (raw: number[] | undefined): [number, number] | null => {
            if (!raw || raw.length < 2) return null;
            const iw = gimg?.naturalWidth || 0;
            const ih = gimg?.naturalHeight || 0;
            if (!iw || !ih) return null;
            const ac = anchorsRef.current as Record<string, number[]>;
            let maxX = 0,
              maxY = 0;
            for (const k of Object.keys(ac)) {
              const v2 = ac[k];
              if (Array.isArray(v2) && v2.length >= 2) {
                maxX = Math.max(maxX, Number(v2[0]) || 0);
                maxY = Math.max(maxY, Number(v2[1]) || 0);
              }
            }
            const looksNormalized = maxX <= 1.2 && maxY <= 1.2;
            const x = Number(raw[0]);
            const y = Number(raw[1]);
            if (Number.isNaN(x) || Number.isNaN(y)) return null;
            if (looksNormalized) return [x * iw, y * ih];
            const baseW = Math.max(maxX, 1);
            const baseH = Math.max(maxY, 1);
            const needsScale = baseW > iw * 1.05 || baseH > ih * 1.05;
            if (needsScale) return [(x / baseW) * iw, (y / baseH) * ih];
            return [x, y];
          };

          // Compute affine garment->user
          const gL = toPx(anchorsRef.current.leftShoulder);
          const gR = toPx(anchorsRef.current.rightShoulder);
          if (!gL || !gR) {
            rafIdRef.current = requestAnimationFrame(render);
            return;
          }
          let a = 1,
            b = 0,
            c = 0,
            d = 1,
            e = 0,
            f = 0;
          const hipMidUser =
            lHip && rHip
              ? ([(lHip[0] + rHip[0]) / 2, (lHip[1] + rHip[1]) / 2] as [
                  number,
                  number
                ])
              : null;
          const gLHpx = toPx(
            (anchorsRef.current as Record<string, number[]>)["leftHip"]
          );
          const gRHpx = toPx(
            (anchorsRef.current as Record<string, number[]>)["rightHip"]
          );
          const hipMidGarment: [number, number] | null =
            gLHpx && gRHpx
              ? ([(gLHpx[0] + gRHpx[0]) / 2, (gLHpx[1] + gRHpx[1]) / 2] as [
                  number,
                  number
                ])
              : ([
                  (gL[0] + gR[0]) / 2,
                  (gL[1] + gR[1]) / 2 + (gimg?.naturalHeight || 800) * 0.2,
                ] as [number, number]);

          if (hipMidUser && hipMidGarment) {
            const [x0, y0] = gL,
              [x1, y1] = gR,
              [x2, y2] = hipMidGarment;
            const [X0, Y0] = lShoulder,
              [X1, Y1] = rShoulder,
              [X2, Y2] = hipMidUser;
            const det = x0 * (y1 - y2) - y0 * (x1 - x2) + (x1 * y2 - y1 * x2);
            if (Math.abs(det) > 1e-6) {
              const inv00 = (y1 - y2) / det,
                inv01 = (x2 - x1) / det,
                inv02 = (x1 * y2 - y1 * x2) / det,
                inv10 = (y2 - y0) / det,
                inv11 = (x0 - x2) / det,
                inv12 = (x2 * y0 - y2 * x0) / det,
                inv20 = (y0 - y1) / det,
                inv21 = (x1 - x0) / det,
                inv22 = (x0 * y1 - y0 * x1) / det;
              a = inv00 * X0 + inv01 * X1 + inv02 * X2;
              c = inv10 * X0 + inv11 * X1 + inv12 * X2;
              e = inv20 * X0 + inv21 * X1 + inv22 * X2;
              b = inv00 * Y0 + inv01 * Y1 + inv02 * Y2;
              d = inv10 * Y0 + inv11 * Y1 + inv12 * Y2;
              f = inv20 * Y0 + inv21 * Y1 + inv22 * Y2;
            } else {
              const angleUser = Math.atan2(
                rShoulder[1] - lShoulder[1],
                rShoulder[0] - lShoulder[0]
              );
              const angleGarment = Math.atan2(gR[1] - gL[1], gR[0] - gL[0]);
              const distUser = Math.hypot(
                rShoulder[0] - lShoulder[0],
                rShoulder[1] - lShoulder[1]
              );
              let distGarment = Math.hypot(gR[0] - gL[0], gR[1] - gL[1]);
              if (distGarment < 5) distGarment = 5;
              let scale = distUser / distGarment;
              scale = Math.min(Math.max(scale, 0.2), 5);
              const rotation = angleUser - angleGarment;
              const m2 = mat2d.create();
              const uMid: [number, number] = [
                (lShoulder[0] + rShoulder[0]) / 2,
                (lShoulder[1] + rShoulder[1]) / 2 + 20, // Slight downward adjustment
              ];
              const gMid: [number, number] = [
                (gL[0] + gR[0]) / 2,
                (gL[1] + gR[1]) / 2,
              ];
              mat2d.translate(m2, m2, uMid);
              mat2d.rotate(m2, m2, rotation);
              mat2d.scale(m2, m2, [scale, scale]);
              mat2d.translate(m2, m2, [-gMid[0], -gMid[1]]);
              a = m2[0];
              b = m2[1];
              c = m2[2];
              d = m2[3];
              e = m2[4];
              f = m2[5];
            }
          } else {
            const angleUser = Math.atan2(
              rShoulder[1] - lShoulder[1],
              rShoulder[0] - lShoulder[0]
            );
            const angleGarment = Math.atan2(gR[1] - gL[1], gR[0] - gL[0]);
            const distUser = Math.hypot(
              rShoulder[0] - lShoulder[0],
              rShoulder[1] - lShoulder[1]
            );
            let distGarment = Math.hypot(gR[0] - gL[0], gR[1] - gL[1]);
            if (distGarment < 5) distGarment = 5;
            let scale = distUser / distGarment;
            scale = Math.min(Math.max(scale, 0.2), 5);
            const rotation = angleUser - angleGarment;
            const m2 = mat2d.create();
            const uMid: [number, number] = [
              (lShoulder[0] + rShoulder[0]) / 2,
              (lShoulder[1] + rShoulder[1]) / 2 + 20, // Slight downward adjustment
            ];
            const gMid: [number, number] = [
              (gL[0] + gR[0]) / 2,
              (gL[1] + gR[1]) / 2,
            ];
            mat2d.translate(m2, m2, uMid);
            mat2d.rotate(m2, m2, rotation);
            mat2d.scale(m2, m2, [scale, scale]);
            mat2d.translate(m2, m2, [-gMid[0], -gMid[1]]);
            a = m2[0];
            b = m2[1];
            c = m2[2];
            d = m2[3];
            e = m2[4];
            f = m2[5];
          }

          // Store transform
          currentMatrixRef.current = [a, b, c, d, e, f];

          // Debug: Log transform values
          if (frameCountRef.current % 60 === 0) {
            console.log("Transform:", { a, b, c, d, e, f });
            console.log(
              "Garment loaded:",
              gimg?.complete,
              gimg?.naturalWidth,
              gimg?.naturalHeight
            );
            console.log("Anchors:", anchorsRef.current);
            console.log("Pose shoulders:", { lShoulder, rShoulder });
          }

          // 4) Composite garment with occlusion offscreen (only if not using R3F overlay)
          if (
            !useR3FOverlay &&
            gimg &&
            gimg.complete &&
            gimg.naturalWidth > 0
          ) {
            console.log(
              "Drawing 2D garment - Image size:",
              gimg.naturalWidth,
              "x",
              gimg.naturalHeight
            );
            console.log("Transform values:", { a, b, c, d, e, f });

            if (!offscreenCanvasRef.current) {
              offscreenCanvasRef.current = document.createElement("canvas");
              offscreenCanvasRef.current.width = VIDEO_W;
              offscreenCanvasRef.current.height = VIDEO_H;
            }
            const off = offscreenCanvasRef.current;
            const octx = off.getContext("2d")!;
            octx.setTransform(1, 0, 0, 1, 0, 0);
            octx.clearRect(0, 0, VIDEO_W, VIDEO_H);

            // Body-fitting garment positioning
            if (lShoulder && rShoulder) {
              // Calculate user's shoulder measurements
              const userShoulderWidth = Math.hypot(
                rShoulder[0] - lShoulder[0],
                rShoulder[1] - lShoulder[1]
              );
              const userShoulderMidX = (lShoulder[0] + rShoulder[0]) / 2;
              const userShoulderMidY = (lShoulder[1] + rShoulder[1]) / 2;

              // Get garment anchor points (these define where shoulders are on the garment)
              // Use the same toPx conversion logic as in the transform
              const toPx = (
                raw: number[] | undefined
              ): [number, number] | null => {
                if (!raw || raw.length < 2) return null;
                const iw = gimg.naturalWidth;
                const ih = gimg.naturalHeight;
                const ac = anchorsRef.current as Record<string, number[]>;
                let maxX = 0,
                  maxY = 0;
                for (const k of Object.keys(ac)) {
                  const v2 = ac[k];
                  if (Array.isArray(v2) && v2.length >= 2) {
                    maxX = Math.max(maxX, Number(v2[0]) || 0);
                    maxY = Math.max(maxY, Number(v2[1]) || 0);
                  }
                }
                const looksNormalized = maxX <= 1.2 && maxY <= 1.2;
                const x = Number(raw[0]);
                const y = Number(raw[1]);
                if (Number.isNaN(x) || Number.isNaN(y)) return null;
                if (looksNormalized) return [x * iw, y * ih];
                const baseW = Math.max(maxX, 1);
                const baseH = Math.max(maxY, 1);
                const needsScale = baseW > iw * 1.05 || baseH > ih * 1.05;
                if (needsScale) return [(x / baseW) * iw, (y / baseH) * ih];
                return [x, y];
              };

              const gL = toPx(anchorsRef.current.leftShoulder);
              const gR = toPx(anchorsRef.current.rightShoulder);

              console.log(
                "Anchor conversion - Raw:",
                anchorsRef.current.leftShoulder,
                anchorsRef.current.rightShoulder
              );
              console.log("Anchor conversion - Processed:", gL, gR);

              if (gL && gR) {
                const garmentShoulderWidth = Math.hypot(
                  gR[0] - gL[0],
                  gR[1] - gL[1]
                );
                const garmentShoulderMidX = (gL[0] + gR[0]) / 2;
                const garmentShoulderMidY = (gL[1] + gR[1]) / 2;

                // Calculate scale to match user's shoulder width
                const scale =
                  userShoulderWidth / Math.max(garmentShoulderWidth, 1);
                const clampedScale = Math.min(Math.max(scale, 0.2), 2.0);

                // Calculate rotation to match user's shoulder angle
                const userAngle = Math.atan2(
                  rShoulder[1] - lShoulder[1],
                  rShoulder[0] - lShoulder[0]
                );
                const garmentAngle = Math.atan2(gR[1] - gL[1], gR[0] - gL[0]);
                const rotation = userAngle - garmentAngle;

                // Position garment so its shoulder midpoint aligns with user's shoulder midpoint
                octx.translate(userShoulderMidX, userShoulderMidY);
                octx.rotate(rotation);
                octx.scale(clampedScale, clampedScale);
                // Mirror the garment horizontally to match the mirrored video
                octx.scale(1, -1);
                octx.translate(-garmentShoulderMidX, -garmentShoulderMidY);

                console.log(
                  "Body fitting - Scale:",
                  clampedScale.toFixed(2),
                  "Rotation:",
                  ((rotation * 180) / Math.PI).toFixed(1),
                  "°"
                );
              } else {
                // Fallback if no garment anchors: center on shoulders with reasonable scale
                const scale = Math.min(userShoulderWidth / 200, 1.0);
                octx.translate(userShoulderMidX, userShoulderMidY - 50);
                octx.scale(scale, scale);
                // Mirror the garment horizontally to match the mirrored video
                octx.scale(-1, 1);
                octx.translate(-gimg.naturalWidth / 2, -100);
              }
            } else {
              // No pose detected: use fixed position
              octx.globalAlpha = 0.5;
              const scale = 0.3;
              const x = VIDEO_W / 2 - (gimg.naturalWidth * scale) / 2;
              const y = 50;
              octx.translate(x, y);
              octx.scale(scale, scale);
              // Mirror the garment horizontally to match the mirrored video
              octx.scale(-1, 1);
            }

            octx.globalAlpha = 0.8;
            octx.drawImage(gimg, 0, 0);
            octx.globalAlpha = 1.0;

            // Advanced cloth rendering if enabled
            if (
              useAdvancedCloth &&
              clothRendererRef.current &&
              lShoulder &&
              rShoulder
            ) {
              try {
                // Update control points with current pose data
                const controlPoints: ControlPoint[] = [
                  {
                    source: [
                      anchorsRef.current.leftShoulder[0],
                      anchorsRef.current.leftShoulder[1],
                    ],
                    target: [lShoulder[0], lShoulder[1]],
                  },
                  {
                    source: [
                      anchorsRef.current.rightShoulder[0],
                      anchorsRef.current.rightShoulder[1],
                    ],
                    target: [rShoulder[0], rShoulder[1]],
                  },
                ];

                // Add hip control points if available
                if (lHip && rHip) {
                  controlPoints.push(
                    {
                      source: [
                        anchorsRef.current.leftHip?.[0] ||
                          anchorsRef.current.leftShoulder[0],
                        anchorsRef.current.leftHip?.[1] ||
                          anchorsRef.current.leftShoulder[1] + 200,
                      ],
                      target: [lHip[0], lHip[1]],
                    },
                    {
                      source: [
                        anchorsRef.current.rightHip?.[0] ||
                          anchorsRef.current.rightShoulder[0],
                        anchorsRef.current.rightHip?.[1] ||
                          anchorsRef.current.rightShoulder[1] + 200,
                      ],
                      target: [rHip[0], rHip[1]],
                    }
                  );
                }

                clothRendererRef.current.updateControlPoints(controlPoints);

                // Add wind effect if enabled
                if (enableWindEffect) {
                  const windStrength =
                    Math.sin(frameCountRef.current * 0.01) * 0.02;
                  clothRendererRef.current.addMouseInteraction(
                    VIDEO_W / 2,
                    VIDEO_H / 2,
                    windStrength
                  );
                }

                // Render cloth with current transform
                clothRendererRef.current.render([a, b, c, d, e, f]);
              } catch (error) {
                console.warn("Cloth rendering error:", error);
              }
            }

            if (occlusionEnabled && mask && lShoulder && rShoulder) {
              if (!occlusionMaskCanvasRef.current) {
                occlusionMaskCanvasRef.current =
                  document.createElement("canvas");
                occlusionMaskCanvasRef.current.width = VIDEO_W;
                occlusionMaskCanvasRef.current.height = VIDEO_H;
              }
              const mcan = occlusionMaskCanvasRef.current;
              const mctx = mcan.getContext("2d")!;
              mctx.setTransform(1, 0, 0, 1, 0, 0);
              mctx.clearRect(0, 0, VIDEO_W, VIDEO_H);
              mctx.save();
              mctx.translate(VIDEO_W, 0);
              mctx.scale(-1, 1);
              mctx.drawImage(mask, 0, 0, VIDEO_W, VIDEO_H);
              mctx.restore();
              const torsoPad = 12;
              const ls = lShoulder;
              const rs = rShoulder;
              const lh =
                lHip ??
                (ls ? ([ls[0], ls[1] + 220] as [number, number]) : null);
              const rh =
                rHip ??
                (rs ? ([rs[0], rs[1] + 220] as [number, number]) : null);
              if (ls && rs && lh && rh) {
                mctx.save();
                mctx.globalCompositeOperation = "destination-out";
                mctx.beginPath();
                mctx.moveTo(ls[0] - torsoPad, ls[1] - torsoPad);
                mctx.lineTo(rs[0] + torsoPad, rs[1] - torsoPad);
                mctx.lineTo(rh[0] + torsoPad, rh[1] + torsoPad);
                mctx.lineTo(lh[0] - torsoPad, lh[1] + torsoPad);
                mctx.closePath();
                mctx.fillStyle = "#fff";
                mctx.fill();
                mctx.restore();
              }
              octx.save();
              octx.setTransform(1, 0, 0, 1, 0, 0);
              octx.globalCompositeOperation = "destination-out";
              octx.drawImage(mcan, 0, 0);
              octx.restore();
            }
            ctx.drawImage(off, 0, 0);

            // 4.5) Debug overlay for pose (keypoints, skeleton, guides)
            if (debugRef.current) {
              const drawDot = (
                x: number,
                y: number,
                color = "#22c55e",
                r = 3
              ) => {
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
              };
              type KP = { x: number; y: number; name?: string; score?: number };
              const byName = (n: string): KP | undefined =>
                (pose.keypoints as unknown as KP[]).find(
                  (k) => k.name?.toLowerCase() === n
                );
              const p = (n: string): [number, number] | null => {
                const k = byName(n);
                if (!k) return null;
                const s = typeof k.score === "number" ? k.score : 1;
                if (s < 0.2) return null;
                return [k.x, k.y];
              };
              const pairs: Array<[string, string]> = [
                ["left_shoulder", "right_shoulder"],
                ["left_shoulder", "left_elbow"],
                ["left_elbow", "left_wrist"],
                ["right_shoulder", "right_elbow"],
                ["right_elbow", "right_wrist"],
                ["left_shoulder", "left_hip"],
                ["right_shoulder", "right_hip"],
                ["left_hip", "right_hip"],
                ["left_hip", "left_knee"],
                ["left_knee", "left_ankle"],
                ["right_hip", "right_knee"],
                ["right_knee", "right_ankle"],
                ["left_eye", "right_eye"],
                ["left_ear", "left_eye"],
                ["right_ear", "right_eye"],
                ["nose", "left_eye"],
                ["nose", "right_eye"],
              ];
              // draw skeleton
              ctx.save();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.lineWidth = 2;
              ctx.strokeStyle = "rgba(56,189,248,0.9)";
              for (const [aName, bName] of pairs) {
                const aPt = p(aName);
                const bPt = p(bName);
                if (!aPt || !bPt) continue;
                ctx.beginPath();
                ctx.moveTo(aPt[0], aPt[1]);
                ctx.lineTo(bPt[0], bPt[1]);
                ctx.stroke();
              }
              // draw keypoints
              for (const k of pose.keypoints as unknown as KP[]) {
                const s = typeof k.score === "number" ? k.score : 1;
                if (s < 0.2) continue;
                drawDot(k.x, k.y, "#22c55e", 3);
              }
              // shoulder/hip guides
              if (lShoulder && rShoulder) {
                ctx.setLineDash([6, 6]);
                ctx.strokeStyle = "#f97316";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(lShoulder[0], lShoulder[1]);
                ctx.lineTo(rShoulder[0], rShoulder[1]);
                ctx.stroke();
                ctx.setLineDash([]);
                const span = Math.hypot(
                  rShoulder[0] - lShoulder[0],
                  rShoulder[1] - lShoulder[1]
                );
                ctx.fillStyle = "#f97316";
                ctx.font = "12px ui-sans-serif, system-ui";
                ctx.fillText(
                  `shoulders: ${span.toFixed(1)} px`,
                  (lShoulder[0] + rShoulder[0]) / 2 + 8,
                  (lShoulder[1] + rShoulder[1]) / 2 - 8
                );
              }
              if (lHip && rHip) {
                ctx.strokeStyle = "#eab308";
                ctx.beginPath();
                ctx.moveTo(lHip[0], lHip[1]);
                ctx.lineTo(rHip[0], rHip[1]);
                ctx.stroke();
              }
              // FPS + pose score text
              const meanScore = (() => {
                const valid = (pose.keypoints as unknown as KP[])
                  .map((k) => (typeof k.score === "number" ? k.score : 1))
                  .filter((s: number) => s > 0);
                if (!valid.length) return 0;
                return (
                  valid.reduce((a: number, b: number) => a + b, 0) /
                  valid.length
                );
              })();
              ctx.fillStyle = "#e5e7eb";
              ctx.font = "12px ui-sans-serif, system-ui";
              ctx.fillText(
                `FPS ${fpsRef.current.toFixed(1)}  Pose ${meanScore.toFixed(
                  2
                )}`,
                10,
                18
              );
              ctx.restore();
            }

            // 4.6) Body parts overlay (colorful body segmentation)
            if (showBodyPartsRef.current && bodyParts) {
              const partColors: Record<number, string> = {
                0: "rgba(0,0,0,0)", // background
                1: "rgba(255,0,0,0.6)", // left face
                2: "rgba(0,255,0,0.6)", // right face
                3: "rgba(0,0,255,0.6)", // left upper arm
                4: "rgba(255,255,0,0.6)", // right upper arm
                5: "rgba(255,0,255,0.6)", // left lower arm
                6: "rgba(0,255,255,0.6)", // right lower arm
                7: "rgba(128,0,0,0.6)", // left hand
                8: "rgba(0,128,0,0.6)", // right hand
                9: "rgba(0,0,128,0.6)", // torso
                10: "rgba(128,128,0,0.6)", // left upper leg
                11: "rgba(128,0,128,0.6)", // right upper leg
                12: "rgba(0,128,128,0.6)", // left lower leg
                13: "rgba(192,192,192,0.6)", // right lower leg
                14: "rgba(128,128,128,0.6)", // left foot
                15: "rgba(255,128,0,0.6)", // right foot
              };

              // Create a temporary canvas to draw colored parts
              const tempCanvas = document.createElement("canvas");
              tempCanvas.width = VIDEO_W;
              tempCanvas.height = VIDEO_H;
              const tempCtx = tempCanvas.getContext("2d")!;

              // Create colored overlay from body parts data
              const imageData = tempCtx.createImageData(VIDEO_W, VIDEO_H);
              const data = imageData.data;

              // Mirror the body parts data since we're mirroring the video
              for (let y = 0; y < VIDEO_H; y++) {
                for (let x = 0; x < VIDEO_W; x++) {
                  const sourceX = VIDEO_W - 1 - x; // mirror horizontally
                  const sourceIdx = (y * VIDEO_W + sourceX) * 4;
                  const destIdx = (y * VIDEO_W + x) * 4;

                  if (sourceIdx < bodyParts.data.length) {
                    const partId = bodyParts.data[sourceIdx]; // part ID is in red channel
                    const color = partColors[partId] || "rgba(0,0,0,0)";

                    if (partId > 0) {
                      // not background
                      // Parse color string to extract RGBA values
                      const match = color.match(
                        /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/
                      );
                      if (match) {
                        data[destIdx] = parseInt(match[1]); // R
                        data[destIdx + 1] = parseInt(match[2]); // G
                        data[destIdx + 2] = parseInt(match[3]); // B
                        data[destIdx + 3] = Math.floor(
                          parseFloat(match[4]) * 255
                        ); // A
                      }
                    }
                  }
                }
              }

              tempCtx.putImageData(imageData, 0, 0);

              // Draw the colored overlay on main canvas
              ctx.save();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.drawImage(tempCanvas, 0, 0);
              ctx.restore();
            }

            // 5) Calibration overlay
            if (calibrateRef.current) {
              const handles: Array<{
                key: string;
                p: [number, number];
                color: string;
              }> = [];
              const ac = anchorsRef.current as Record<string, number[]>;
              const keys: Array<{ key: string; color: string }> = [
                { key: "leftShoulder", color: "#4ade80" },
                { key: "rightShoulder", color: "#60a5fa" },
                { key: "leftHip", color: "#f472b6" },
                { key: "rightHip", color: "#f59e0b" },
              ];
              for (const { key, color } of keys) {
                const raw = ac[key];
                const px = toPx(raw);
                if (px) {
                  const tp = applyAffine(currentMatrixRef.current, px);
                  handles.push({ key, p: tp, color });
                }
              }
              ctx.save();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              for (const h of handles) {
                ctx.beginPath();
                ctx.arc(h.p[0], h.p[1], 7, 0, Math.PI * 2);
                ctx.fillStyle = h.color;
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = "#111827";
                ctx.stroke();
              }
              const lsH = handles.find((h) => h.key === "leftShoulder");
              const rsH = handles.find((h) => h.key === "rightShoulder");
              if (lsH && rsH) {
                ctx.beginPath();
                ctx.moveTo(lsH.p[0], lsH.p[1]);
                ctx.lineTo(rsH.p[0], rsH.p[1]);
                ctx.strokeStyle = "#e5e7eb";
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
              ctx.restore();
            }
          }
        }
      }

      frameCountRef.current++;
      const anyVideo = v as unknown as {
        requestVideoFrameCallback?: (cb: () => void) => void;
      };
      if (typeof anyVideo.requestVideoFrameCallback === "function") {
        anyVideo.requestVideoFrameCallback(() => {
          rafIdRef.current = requestAnimationFrame(render);
        });
      } else {
        rafIdRef.current = requestAnimationFrame(render);
      }
    };
    rafIdRef.current = requestAnimationFrame(render);
  }, [
    occlusionEnabled,
    useAdvancedCloth,
    enableWindEffect,
    enableMovementSync,
    useR3FOverlay,
  ]);

  useEffect(() => {
    let mounted = true;
    let localStream: MediaStream | null = null;

    (async () => {
      await tf.setBackend("webgl");
      await tf.ready();

      // Load models
      const detector = await posedetection.createDetector(
        posedetection.SupportedModels.MoveNet,
        { modelType: posedetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
      );
      detectorRef.current = detector;

      const segmenter = await bodySegmentation.createSegmenter(
        bodySegmentation.SupportedModels.BodyPix,
        {
          runtime: "tfjs",
          // modelType options typically include 'resnet50' (quality) or 'mobilenetv1' (speed)
          modelType: "resnet50",
          // Reasonable defaults that are supported by BodyPix
          outputStride: 16,
          multiplier: 1.0,
          quantBytes: 2,
        } as unknown as bodySegmentation.BodyPixModelConfig
      );
      segmenterRef.current = segmenter;

      // Load 3D models
      await depthEstimatorRef.current.loadModel();
      await garment3DRef.current.loadModel();

      // Webcam
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: VIDEO_W, height: VIDEO_H, facingMode: "environment" },
        audio: false,
      });
      if (!mounted) return;
      localStream = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      // Ensure metadata is ready before play; autoplay can fail without user gesture on some browsers
      await new Promise<void>((res) => {
        if (v.readyState >= 1) return res();
        v.onloadedmetadata = () => res();
      });
      try {
        await v.play();
      } catch {
        // Ignore autoplay errors; the loop will still render the last frame
      }

      // Garment img – don't block forever if the path is invalid
      garmentImgRef.current.crossOrigin = "anonymous";
      console.log("Loading garment image from:", garment.image);
      await new Promise<void>((res) => {
        const img = garmentImgRef.current;
        let settled = false;
        const done = async () => {
          if (!settled) {
            settled = true;

            console.log(
              "Garment image load event fired. Complete:",
              img.complete,
              "Natural size:",
              img.naturalWidth,
              "x",
              img.naturalHeight
            );

            // Auto-detect anchors when image loads
            if (img.complete && img.naturalWidth > 0) {
              try {
                setDynamicAnchorsLoading(true);
                const analysis = await analyzeGarmentImage(img);
                console.log("Garment analysis:", analysis);

                const detectedAnchors = await detectDynamicAnchors(img);
                console.log("Dynamic anchors detected:", detectedAnchors);

                // If confidence is good, update anchors
                if (detectedAnchors.confidence > 0.6) {
                  anchorsRef.current = {
                    leftShoulder: detectedAnchors.leftShoulder,
                    rightShoulder: detectedAnchors.rightShoulder,
                    leftHip: detectedAnchors.leftHip,
                    rightHip: detectedAnchors.rightHip,
                  };
                  setUseDynamicAnchors(true);
                  console.log(
                    "Applied dynamic anchors with confidence:",
                    detectedAnchors.confidence
                  );
                } else {
                  // Fallback to type-based anchors
                  const typeBasedAnchors =
                    generateAnchorsFromGarmentType(analysis);
                  anchorsRef.current = {
                    leftShoulder: typeBasedAnchors.leftShoulder,
                    rightShoulder: typeBasedAnchors.rightShoulder,
                    leftHip: typeBasedAnchors.leftHip,
                    rightHip: typeBasedAnchors.rightHip,
                  };
                  setUseDynamicAnchors(true);
                  console.log(
                    "Applied type-based anchors for",
                    analysis.silhouette
                  );
                }

                // Generate 3D mesh if 3D is enabled
                if (enable3D && use3DMesh) {
                  try {
                    const mesh = await garment3DRef.current.generate3DMesh(img);
                    if (mesh) {
                      garmentMeshRef.current = mesh;
                      console.log(
                        "Generated 3D mesh with",
                        mesh.vertices.length,
                        "vertices"
                      );
                    }
                  } catch (error) {
                    console.warn("Failed to generate 3D mesh:", error);
                  }
                }

                // Initialize advanced cloth renderer if enabled
                if (useAdvancedCloth && clothCanvasRef.current) {
                  try {
                    // Try Three.js first, fall back to WebGL, then Canvas 2D
                    let renderMode = clothRenderMode;
                    let fallbackAttempted = false;

                    const initClothRenderer = (mode: RenderMode) => {
                      try {
                        clothRendererRef.current = new CompositeClothRenderer(
                          clothCanvasRef.current!,
                          {
                            mode: mode,
                            enablePhysics: enableClothPhysics,
                            enableWindEffect: enableWindEffect,
                            enableCollision: true,
                            opacity: 0.85,
                            quality: "high", // Use high quality by default
                          }
                        );

                        // Create comprehensive control points from anchors
                        const controlPoints: ControlPoint[] = [
                          {
                            source: [
                              anchorsRef.current.leftShoulder[0],
                              anchorsRef.current.leftShoulder[1],
                            ],
                            target: [VIDEO_W * 0.3, VIDEO_H * 0.2], // Left shoulder position
                          },
                          {
                            source: [
                              anchorsRef.current.rightShoulder[0],
                              anchorsRef.current.rightShoulder[1],
                            ],
                            target: [VIDEO_W * 0.7, VIDEO_H * 0.2], // Right shoulder position
                          },
                        ];

                        // Add hip control points if available
                        if (
                          anchorsRef.current.leftHip &&
                          anchorsRef.current.rightHip
                        ) {
                          controlPoints.push(
                            {
                              source: [
                                anchorsRef.current.leftHip[0],
                                anchorsRef.current.leftHip[1],
                              ],
                              target: [VIDEO_W * 0.35, VIDEO_H * 0.6], // Left hip position
                            },
                            {
                              source: [
                                anchorsRef.current.rightHip[0],
                                anchorsRef.current.rightHip[1],
                              ],
                              target: [VIDEO_W * 0.65, VIDEO_H * 0.6], // Right hip position
                            }
                          );
                        }

                        // Initialize with realistic garment dimensions
                        const garmentWidth = img.naturalWidth / 100; // Scale to reasonable size
                        const garmentHeight = img.naturalHeight / 100;

                        clothRendererRef.current.initializeCloth(
                          img,
                          controlPoints,
                          Math.max(garmentWidth, 2),
                          Math.max(garmentHeight, 3)
                        );

                        clothRendererRef.current.startAnimation();

                        console.log(
                          `Advanced cloth renderer initialized with ${mode} mode`
                        );
                        return true;
                      } catch (error) {
                        console.warn(
                          `Failed to initialize cloth renderer with ${mode}:`,
                          error
                        );
                        return false;
                      }
                    };

                    // Try to initialize with the preferred mode
                    if (!initClothRenderer(renderMode)) {
                      // Fallback sequence: Three.js -> WebGL -> Canvas 2D
                      if (
                        renderMode === RenderMode.THREEJS &&
                        !fallbackAttempted
                      ) {
                        console.log("Falling back to WebGL mode");
                        renderMode = RenderMode.WEBGL;
                        fallbackAttempted = true;
                        if (!initClothRenderer(renderMode)) {
                          console.log("Falling back to Canvas 2D mode");
                          renderMode = RenderMode.CANVAS_2D;
                          initClothRenderer(renderMode);
                        }
                      } else if (
                        renderMode === RenderMode.WEBGL &&
                        !fallbackAttempted
                      ) {
                        console.log("Falling back to Canvas 2D mode");
                        renderMode = RenderMode.CANVAS_2D;
                        fallbackAttempted = true;
                        initClothRenderer(renderMode);
                      }
                    }

                    // Update the render mode state if fallback occurred
                    if (renderMode !== clothRenderMode) {
                      setClothRenderMode(renderMode);
                    }
                  } catch (error) {
                    console.warn(
                      "Critical error in cloth renderer initialization:",
                      error
                    );
                    // Disable advanced cloth if all initialization attempts fail
                    setUseAdvancedCloth(false);
                  }
                }
              } catch (error) {
                console.warn("Failed to detect dynamic anchors:", error);
                // Keep original anchors
              } finally {
                setDynamicAnchorsLoading(false);
              }
            }

            res();
          }
        };
        img.onload = done;
        img.onerror = done;
        // As a safety net, resolve after 1.5s even if no event fires
        setTimeout(done, 1500);
        img.src = garment.image || "";
      });

      setReady(true);
      loop();
    })();

    return () => {
      mounted = false;
      // Stop camera tracks on unmount
      localStream?.getTracks().forEach((t) => t.stop());
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      // Cleanup cloth renderer
      if (clothRendererRef.current) {
        clothRendererRef.current.dispose();
        clothRendererRef.current = null;
      }
    };
  }, [
    garment.image,
    loop,
    enable3D,
    use3DMesh,
    useAdvancedCloth,
    clothRenderMode,
    enableClothPhysics,
    enableWindEffect,
  ]);

  // Keyboard toggles: occlusion ('o') and calibration ('c')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "o") setOcclusionEnabled((v) => !v);
      if (e.key.toLowerCase() === "c") setCalibrate((v) => !v);
      if (e.key.toLowerCase() === "d") setDebugPose((v) => !v);
      if (e.key.toLowerCase() === "b") setShowBodyParts((v) => !v);
      if (e.key.toLowerCase() === "3") setEnable3D((v) => !v);
      if (e.key.toLowerCase() === "m") setUse3DMesh((v) => !v);
      if (e.key.toLowerCase() === "t") setUseAdvancedCloth((v) => !v);
      if (e.key.toLowerCase() === "p") setEnableClothPhysics((v) => !v);
      if (e.key.toLowerCase() === "w") setEnableWindEffect((v) => !v);
      if (e.key.toLowerCase() === "y") setEnableMovementSync((v) => !v);
      if (e.key.toLowerCase() === "g") setUseR3FOverlay((v) => !v);
      if (e.key.toLowerCase() === "r") {
        // Cycle through render modes including perspective
        setClothRenderMode((prev) => {
          switch (prev) {
            case RenderMode.CANVAS_2D:
              return RenderMode.WEBGL;
            case RenderMode.WEBGL:
              return RenderMode.THREEJS;
            case RenderMode.THREEJS:
              return RenderMode.PERSPECTIVE; // Add perspective mode
            case RenderMode.PERSPECTIVE:
              return RenderMode.CANVAS_2D;
            default:
              return RenderMode.CANVAS_2D;
          }
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [garment.anchors]);

  // Pointer interactions for calibration dragging
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let draggingKey: string | null = null;
    const RADIUS = 12;

    const getPointer = (e: PointerEvent): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      return [x, y];
    };

    const hitTest = (pt: [number, number]): string | null => {
      // Build current handle positions from anchors via current matrix
      const ac = anchorsRef.current as Record<string, number[]>;
      const keys = ["leftShoulder", "rightShoulder", "leftHip", "rightHip"];
      const img = garmentImgRef.current;
      const toPx = (raw: number[] | undefined): [number, number] | null => {
        if (!raw || raw.length < 2) return null;
        const iw = img?.naturalWidth || 0;
        const ih = img?.naturalHeight || 0;
        if (!iw || !ih) return null;
        const x = raw[0];
        const y = raw[1];
        const useNormalized = x >= 0 && x <= 1.2 && y >= 0 && y <= 1.2;
        return useNormalized
          ? ([x * iw, y * ih] as [number, number])
          : ([x, y] as [number, number]);
      };
      for (const key of keys) {
        const raw = ac[key];
        const px = toPx(raw);
        if (px) {
          const tp = applyAffine(currentMatrixRef.current, px);
          const dx = tp[0] - pt[0];
          const dy = tp[1] - pt[1];
          if (dx * dx + dy * dy <= RADIUS * RADIUS) return key;
        }
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      if (!calibrateRef.current) return;
      const pt = getPointer(e);

      // Add cloth interaction
      if (useAdvancedCloth && clothRendererRef.current) {
        clothRendererRef.current.addMouseInteraction(pt[0], pt[1], 0.1);
      }

      const key = hitTest(pt);
      if (key) {
        draggingKey = key;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore unsupported pointer capture
        }
        e.preventDefault();
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!calibrateRef.current || !draggingKey) return;
      const inv = invertAffine(currentMatrixRef.current);
      if (!inv) return;
      const [cx, cy] = getPointer(e);
      // Map canvas coords back to garment image coords
      const [a, b, c, d, ex, fy] = inv;
      const gx = a * cx + c * cy + ex;
      const gy = b * cx + d * cy + fy;
      setEditAnchors((prev) => {
        const next = { ...prev, [draggingKey!]: [gx, gy] } as Anchors;
        anchorsRef.current = next;
        return next;
      });
      e.preventDefault();
    };
    const onUp = (e: PointerEvent) => {
      if (draggingKey) {
        draggingKey = null;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore unsupported pointer capture
        }
        e.preventDefault();
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    // Do not add 'pointerleave' with any-cast to satisfy strict typing
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      // removed pointerleave listener
    };
  }, [useAdvancedCloth]);

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <video
        ref={videoRef}
        width={VIDEO_W}
        height={VIDEO_H}
        style={{ display: "none" }}
        playsInline
        muted
      />
      <div style={{ position: "relative" }}>
        <canvas
          ref={canvasRef}
          width={VIDEO_W}
          height={VIDEO_H}
          style={{ borderRadius: 12, width: VIDEO_W, height: VIDEO_H }}
        />
        {useAdvancedCloth && !useR3FOverlay && (
          <canvas
            ref={clothCanvasRef}
            width={VIDEO_W}
            height={VIDEO_H}
            style={{
              borderRadius: 12,
              width: VIDEO_W,
              height: VIDEO_H,
              position: "absolute",
              top: 0,
              left: 0,
              pointerEvents: "none",
            }}
          />
        )}
        {useR3FOverlay && (
          <GarmentOverlay3D
            enabled={true}
            width={VIDEO_W}
            height={VIDEO_H}
            garmentImage={garmentImgRef.current}
            transform={currentMatrixRef.current}
            movement={currentMovement}
            garmentType="emerald"
          />
        )}
      </div>
      <div className="max-w-xl text-center absolute bottom-0 left-0">
        {ready ? (
          <div className="flex flex-col justify-start text-start p-2 space-y-1 bg-black bg-opacity-50 text-white text-l  rounded m-2">
            <p>Occlusion: {occlusionEnabled ? "on" : "off"} (press 'o').</p>
            <p>Calibrate: {calibrate ? "on" : "off"} (press 'c').</p>
            <p>Debug: {debugPose ? "on" : "off"} (press 'd').</p>
            <p>Body parts: {showBodyParts ? "on" : "off"} (press 'b').</p>
            <p>3D Mode: {enable3D ? "on" : "off"} (press '3').</p>
            <p>3D Mesh: {use3DMesh ? "on" : "off"} (press 'm').</p>
            <p>
              Advanced Cloth: {useAdvancedCloth ? "on" : "off"} (press 't').
            </p>
            <p>Physics: {enableClothPhysics ? "on" : "off"} (press 'p').</p>
            <p>Wind: {enableWindEffect ? "on" : "off"} (press 'w').</p>
            <p>
              Movement Sync: {enableMovementSync ? "on" : "off"} (press 'y').
            </p>
            {enableMovementSync && currentMovement && (
              <p>
                Movement: {currentMovement.type} (
                {currentMovement.intensity.toFixed(2)})
              </p>
            )}
            <p>Render Mode: {clothRenderMode} (press 'r').</p>
            <p>R3F Overlay: {useR3FOverlay ? "on" : "off"} (press 'g').</p>
            <p>
              {dynamicAnchorsLoading
                ? "Detecting anchors..."
                : useDynamicAnchors
                ? "Auto anchors: ON"
                : "Manual anchors"}{" "}
            </p>
          </div>
        ) : (
          "Loading models…"
        )}
      </div>
    </div>
  );
}
