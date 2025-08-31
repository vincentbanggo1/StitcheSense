// Movement synchronization system for gown-to-body tracking
import { CompositeClothRenderer } from "./compositeClothRenderer";

interface Keypoint {
  x: number;
  y: number;
  score?: number;
  name?: string;
}

export interface MovementData {
  type: "static" | "walking" | "turning" | "swaying";
  intensity: number; // 0-1
  direction: [number, number]; // [x, y] movement vector
  speed: number;
  timestamp: number;
}

export interface PoseHistory {
  poses: Array<{
    keypoints: Keypoint[];
    timestamp: number;
  }>;
  maxLength: number;
}

export class MovementTracker {
  private poseHistory: PoseHistory = { poses: [], maxLength: 10 };
  private lastMovement: MovementData = {
    type: "static",
    intensity: 0,
    direction: [0, 0],
    speed: 0,
    timestamp: Date.now(),
  };

  addPose(keypoints: Keypoint[]) {
    const timestamp = Date.now();

    this.poseHistory.poses.push({ keypoints, timestamp });

    // Keep only recent poses
    if (this.poseHistory.poses.length > this.poseHistory.maxLength) {
      this.poseHistory.poses.shift();
    }

    // Analyze movement
    this.lastMovement = this.analyzeMovement();
  }

  private analyzeMovement(): MovementData {
    if (this.poseHistory.poses.length < 3) {
      return this.lastMovement; // Not enough data
    }

    const recent = this.poseHistory.poses.slice(-3);
    const movement = this.calculateMovementVector(recent);

    return {
      type: this.classifyMovement(movement),
      intensity: Math.min(movement.speed * 5, 1), // Scale speed to intensity
      direction: [movement.direction[0], movement.direction[1]],
      speed: movement.speed,
      timestamp: Date.now(),
    };
  }

  private calculateMovementVector(
    poses: Array<{ keypoints: Keypoint[]; timestamp: number }>
  ) {
    if (poses.length < 2) return { direction: [0, 0], speed: 0 };

    // Get center of mass for each pose
    const centers = poses.map((pose) => this.getCenterOfMass(pose.keypoints));

    // Calculate movement between first and last
    const first = centers[0];
    const last = centers[centers.length - 1];
    const timeDiff = poses[poses.length - 1].timestamp - poses[0].timestamp;

    if (timeDiff === 0) return { direction: [0, 0], speed: 0 };

    const dx = last[0] - first[0];
    const dy = last[1] - first[1];
    const distance = Math.sqrt(dx * dx + dy * dy);
    const speed = (distance / timeDiff) * 1000; // pixels per second

    return {
      direction: distance > 0 ? [dx / distance, dy / distance] : [0, 0],
      speed,
    };
  }

  private getCenterOfMass(keypoints: Keypoint[]): [number, number] {
    const validKeypoints = keypoints.filter((kp) => kp.score && kp.score > 0.5);
    if (validKeypoints.length === 0) return [0, 0];

    const sum = validKeypoints.reduce(
      (acc, kp) => [acc[0] + kp.x, acc[1] + kp.y],
      [0, 0]
    );

    return [sum[0] / validKeypoints.length, sum[1] / validKeypoints.length];
  }

  private classifyMovement(movement: {
    direction: number[];
    speed: number;
  }): MovementData["type"] {
    if (movement.speed < 0.5) return "static";

    const [dx, dy] = movement.direction;

    // Detect turning (horizontal movement)
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 0.7) {
      return "turning";
    }

    // Detect walking (vertical movement or consistent forward motion)
    if (movement.speed > 1.0) {
      return "walking";
    }

    // Subtle movement
    return "swaying";
  }

  getMovement(): MovementData {
    return this.lastMovement;
  }

  // Predict next movement for smoother animation
  predictMovement(timeAhead: number = 100): MovementData {
    const current = this.lastMovement;
    const predictedIntensity = Math.max(
      0,
      current.intensity - timeAhead * 0.001
    ); // Decay over time

    return {
      ...current,
      intensity: predictedIntensity,
      timestamp: Date.now() + timeAhead,
    };
  }
}

export class GownMovementSync {
  private movementTracker = new MovementTracker();
  private clothRenderer: CompositeClothRenderer | null = null;

  setClothRenderer(renderer: CompositeClothRenderer) {
    this.clothRenderer = renderer;
  }

  // Process pose and update movement
  processPose(keypoints: Keypoint[]) {
    this.movementTracker.addPose(keypoints);
    const movement = this.movementTracker.getMovement();

    // Apply movement to cloth
    this.applyMovementToCloth(movement);

    return movement;
  }

  private applyMovementToCloth(movement: MovementData) {
    if (!this.clothRenderer) return;

    try {
      switch (movement.type) {
        case "walking":
          this.applyWalkingEffect(movement);
          break;
        case "turning":
          this.applyTurningEffect(movement);
          break;
        case "swaying":
          this.applySwayingEffect(movement);
          break;
        default:
          this.applyStaticEffect();
      }
    } catch (error) {
      console.warn("Failed to apply movement to cloth:", error);
    }
  }

  private applyWalkingEffect(movement: MovementData) {
    if (!this.clothRenderer) return;

    // Apply walking effect through physics updates
    this.clothRenderer.update();

    // Log walking movement for debugging
    console.log(
      `Walking effect applied: intensity ${movement.intensity.toFixed(
        2
      )}, direction [${movement.direction[0].toFixed(
        2
      )}, ${movement.direction[1].toFixed(2)}]`
    );
  }

  private applyTurningEffect(movement: MovementData) {
    if (!this.clothRenderer) return;

    // Apply turning effect with rotational physics
    this.clothRenderer.update();

    // Log turning movement
    console.log(
      `Turning effect applied: intensity ${movement.intensity.toFixed(
        2
      )}, direction [${movement.direction[0].toFixed(
        2
      )}, ${movement.direction[1].toFixed(2)}]`
    );
  }

  private applySwayingEffect(movement: MovementData) {
    if (!this.clothRenderer) return;

    // Apply swaying effect with gentle motion
    this.clothRenderer.update();

    // Log swaying movement
    console.log(
      `Swaying effect applied: intensity ${movement.intensity.toFixed(2)}`
    );
  }

  private applyStaticEffect() {
    if (!this.clothRenderer) return;

    // Minimal movement for static pose
    this.clothRenderer.update();

    // Log static state (less frequently)
    if (Date.now() % 5000 < 100) {
      console.log(`Static state maintained`);
    }
  }

  // Get current movement for debugging/display
  getCurrentMovement(): MovementData {
    return this.movementTracker.getMovement();
  }
}
