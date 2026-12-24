import { marketing } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, type PerspectiveCamera } from "three";
import { lens, shotAt } from "@/lib/sceneCamera";
import { nextPixelRatio } from "@/lib/deviceCapability";
import { sinceGoal } from "@/lib/match/match";
import { SHOTS } from "./sceneLayout";
import { MAX_FRAME_SECONDS, useWorld } from "./world";

const { cameraDamping, designAspect, maxFov } = marketing.scene;

/**
 * How far the picture slides away from the copy, as a share of the screen: right of the copy on a
 * wide screen, above it on a narrow one.
 */
const WIDE_SHIFT = { x: 0.13, y: 0.02 } as const;
const TALL_SHIFT = { x: 0, y: 0.15 } as const;

/** How tightly the camera follows the ball, per second. */
const BALL_DAMPING = 3;

/** Moves the camera from shot to shot as the visitor scrolls, following the play inside each one. */
export function Director({ onFirstFrame }: { onFirstFrame: () => void }) {
  const { match, journey, track } = useWorld();
  const started = useRef(false);
  const watched = useRef({ x: match.focus.x, z: match.focus.z });

  useFrame(({ camera, size, clock }, delta) => {
    const lensed = camera as PerspectiveCamera;
    const step = Math.min(delta, MAX_FRAME_SECONDS);
    track.current = MathUtils.damp(
      track.current,
      journey.position,
      cameraDamping,
      step,
    );

    // An operator follows the ball more tightly than the Teams' shape does, and stays with the
    // scorer once it is in.
    const subject = sinceGoal(match) > 0 ? match.focus : match.ball;
    watched.current.x = MathUtils.damp(
      watched.current.x,
      subject.x,
      BALL_DAMPING,
      step,
    );
    watched.current.z = MathUtils.damp(
      watched.current.z,
      subject.z,
      BALL_DAMPING,
      step,
    );
    const { position, target, fov } = shotAt(
      track.current,
      SHOTS,
      watched.current,
    );
    const aspect = size.width / size.height;
    // An operator's breathing: small enough not to notice, enough that no shot is ever a still.
    const time = clock.elapsedTime;
    const reach = Math.hypot(
      position[0] - target[0],
      position[1] - target[1],
      position[2] - target[2],
    );
    camera.position.set(
      position[0] + Math.sin(time * 0.21) * reach * 0.012,
      position[1] + Math.sin(time * 0.33 + 1) * reach * 0.004,
      position[2] + Math.cos(time * 0.17) * reach * 0.012,
    );
    camera.lookAt(...target);

    lensed.fov = lens(fov, aspect, { designAspect, maxFov });
    // From a phone held upright (0) to a wide screen (1).
    const wide = MathUtils.smoothstep(aspect, 0.8, 1.4);
    const x = MathUtils.lerp(TALL_SHIFT.x, WIDE_SHIFT.x, wide);
    const y = MathUtils.lerp(TALL_SHIFT.y, WIDE_SHIFT.y, wide);
    lensed.setViewOffset(
      size.width,
      size.height,
      -x * size.width,
      y * size.height,
      size.width,
      size.height,
    );

    if (!started.current) {
      started.current = true;
      // This runs before the frame is drawn: report it on the next one, when there are pixels.
      requestAnimationFrame(onFirstFrame);
    }
  });

  return null;
}

/** Seconds between two decisions about resolution. */
const REVIEW_EVERY = 1.5;

/** Trades resolution for smoothness on a device that cannot keep up. */
export function AdaptiveResolution({ max }: { max: number }) {
  const review = useRef({ time: 0, frames: 0, raised: 0 });

  useFrame(({ gl, setDpr }, delta) => {
    // A long pause (a hidden tab, a debugger) says nothing about speed.
    if (delta > 0.25) return;
    const current = review.current;
    current.time += delta;
    current.frames += 1;
    if (current.time < REVIEW_EVERY) return;
    const ratio = gl.getPixelRatio();
    const next = nextPixelRatio(ratio, current.time / current.frames, max);
    // Going back up is only worth trying a couple of times: after that, this is what it can do.
    if (next > ratio) current.raised += 1;
    if (next < ratio || (next > ratio && current.raised <= 2)) setDpr(next);
    current.time = 0;
    current.frames = 0;
  });

  return null;
}
