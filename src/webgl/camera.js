const PITCH_LIMIT = (89 * Math.PI) / 180;
/** Camera orientation in radians, with a stable horizontal basis even at maximum pitch. */
export class Camera {
  constructor() {
    this.p = [36, 32, 44];
    this.yaw = -0.65;
    this.pitch = -0.27;
    this.eyeOffset = 0.67;
  }
  look(dx, dy, sensitivity) {
    this.yaw = (this.yaw + dx * sensitivity) % (2 * Math.PI);
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * sensitivity));
  }
  get groundForward() {
    return [Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
  }
  get right() {
    return [Math.cos(this.yaw), 0, Math.sin(this.yaw)];
  }
  get forward() {
    const [x, , z] = this.groundForward,
      c = Math.cos(this.pitch);
    return [x * c, Math.sin(this.pitch), z * c];
  }
  sync(body) {
    this.p = [body.p[0], body.p[1] + this.eyeOffset, body.p[2]];
  }
}
