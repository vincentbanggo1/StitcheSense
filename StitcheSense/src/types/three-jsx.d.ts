/* eslint-disable @typescript-eslint/no-explicit-any */
import "@react-three/fiber";

// Minimal intrinsic elements to satisfy TS for initial integration. Replace with proper types later.
declare global {
  namespace JSX {
    interface IntrinsicElements {
      mesh: any;
      planeGeometry: any;
      meshBasicMaterial: any;
      primitive: any;
      Canvas: any;
      primitive: any;
    }
  }
}
export {};
