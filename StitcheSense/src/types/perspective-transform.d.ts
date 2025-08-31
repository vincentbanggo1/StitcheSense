// Type definitions for perspective-transform
declare module "perspective-transform" {
  interface PerspectiveTransform {
    transform(x: number, y: number): [number, number];
    transformInverse(x: number, y: number): [number, number];
  }

  function PerspT(
    src: [number, number, number, number, number, number, number, number],
    dst: [number, number, number, number, number, number, number, number]
  ): PerspectiveTransform;

  export = PerspT;
}
