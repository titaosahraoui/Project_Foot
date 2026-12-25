/** PROTOTYPE (#253). The three versions of the badge moment. The words around them are in Stage. */
import { DIVISIONS, divisionName, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { FONT } from "../../theme/font-names";
import { Ball, Burst, Flash, Glow, Rays, Shine, type Clock } from "./pieces";
import { backOut, bump, easeIn, easeInOut, easeOut, FLIGHT, part, pieces, type Scene, type Timeline } from "./timeline";

type Props = { t: Clock; line: Timeline; scene: Scene; size: number };
const FILL = { position: "absolute", left: 0, top: 0 } as const;

function Behind({ t, line, scene, size }: Props) {
  return (
    <>
      <Glow t={t} land={line.land} level={scene.to} size={size * 2.1} />
      <Rays t={t} land={line.land} level={scene.to} size={size * 2.3} />
    </>
  );
}

// ------------------------------------------------------------------ A: The stitch

/** The way a panel points, in degrees. The pentagon (-1) drops straight in. */
const pointing = (panel: number) => -54 + panel * 72;

function FlyingPiece({ t, at, panel, level, size }: { t: Clock; at: number; panel: number; level: DivisionLevel; size: number }) {
  const a = (pointing(panel) * Math.PI) / 180;
  const [dx, dy] = panel < 0 ? [0, 0] : [Math.cos(a), Math.sin(a)];
  const style = useAnimatedStyle(() => {
    const p = easeIn(part(t.value, at - FLIGHT, at));
    const out = 1 - p;
    // Pushed in a touch too far on contact, then back out to its seam.
    const press = bump(part(t.value, at, at + 200)) * -0.03;
    return {
      opacity: part(t.value, at - FLIGHT, at - FLIGHT + 90),
      transform: [
        { translateX: dx * size * (0.95 * out + press) },
        { translateY: dy * size * (0.95 * out + press) },
        { rotate: `${out * 70}deg` },
        { scale: 1 + out * 1.3 },
      ],
    };
  });
  return (
    <Animated.View style={[FILL, style]}>
      <Ball level={level} size={size} base={false} core={panel < 0} panels={panel < 0 ? [] : [panel]} />
    </Animated.View>
  );
}

export function Stitch({ t, line, scene, size }: Props) {
  const { from, to } = scene;
  const flying = pieces(scene);
  const last = flying[flying.length - 1]!;
  const spread = line.land + 40;
  // The new metal runs out from the panel that just landed, across to the far side.
  const angle = last < 0 ? 90 : pointing(last) + 180;
  const box = size * 1.5;
  const pad = (box - size) / 2;
  const lands = line.lands;

  const whole = useAnimatedStyle(() => {
    let hit = 0;
    for (const at of lands) hit += bump(part(t.value, at, at + 170));
    const breath = 0.94 + 0.06 * easeOut(part(t.value, 0, 400));
    const pop = 0.1 * bump(part(t.value, line.land + 120, line.land + 520));
    return { transform: [{ scale: breath * (1 - 0.055 * Math.min(1, hit)) + pop }] };
  });
  const wipe = useAnimatedStyle(() => ({ transform: [{ translateX: -box * (1 - easeInOut(part(t.value, spread, spread + 460))) }] }));
  const unwipe = useAnimatedStyle(() => ({ transform: [{ translateX: box * (1 - easeInOut(part(t.value, spread, spread + 460))) }] }));
  const edge = useAnimatedStyle(() => {
    const p = part(t.value, spread, spread + 460);
    // As long as the ball is wide where the line crosses it, so it never sticks out.
    const x = (easeInOut(p) * box - box / 2) / (size * 0.48);
    return { opacity: bump(p) * 0.9, transform: [{ scaleY: Math.sqrt(Math.max(0, 1 - x * x)) }] };
  });

  return (
    <View style={{ width: size, height: size }}>
      <Behind t={t} line={line} scene={scene} size={size} />
      <Animated.View style={[{ width: size, height: size }, whole]}>
        {from === null ? <Ball level={to} size={size} panels={[]} core="empty" /> : <Ball level={from} size={size} />}
        {flying.map((panel, i) => <FlyingPiece key={panel} t={t} at={lands[i]!} panel={panel} level={to} size={size} />)}
        <View pointerEvents="none" style={{ position: "absolute", left: -pad, top: -pad, width: box, height: box, transform: [{ rotate: `${angle}deg` }] }}>
          <Animated.View style={[{ width: box, height: box, overflow: "hidden" }, wipe]}>
            <Animated.View style={[{ width: box, height: box }, unwipe]}>
              <View style={{ position: "absolute", left: pad, top: pad, transform: [{ rotate: `${-angle}deg` }] }}><Ball level={to} size={size} /></View>
            </Animated.View>
            <Animated.View style={[{ position: "absolute", right: 0, top: pad, width: 3, height: size, backgroundColor: "#fff" }, edge]} />
          </Animated.View>
        </View>
        <Shine t={t} at={spread + 480} size={size} />
      </Animated.View>
      <Burst t={t} land={line.land} level={to} size={size} />
    </View>
  );
}

// ------------------------------------------------------------------ B: The strike

export function Strike({ t, line, scene, size }: Props) {
  const { from, to } = scene;
  const old = useAnimatedStyle(() => {
    const wind = bump(part(t.value, 80, 330));
    const p = easeIn(part(t.value, 280, 720));
    return {
      opacity: 1 - part(t.value, 640, 720),
      transform: [
        { perspective: 700 },
        { translateX: size * 0.55 * p },
        { translateY: size * (0.06 * wind - 0.75 * p) },
        { rotateY: `${620 * p}deg` },
        { scale: 1 - 0.08 * wind - 0.88 * p },
      ],
    };
  });
  const fresh = useAnimatedStyle(() => {
    const p = part(t.value, 720, line.land);
    const e = easeOut(p);
    const squash = 0.09 * bump(part(t.value, line.land, line.land + 220));
    return {
      opacity: part(t.value, 720, 780),
      transform: [
        { perspective: 700 },
        { translateX: size * 0.55 * (1 - e) },
        { translateY: -size * 0.75 * (1 - e) },
        { rotateY: `${-720 * (1 - e)}deg` },
        { scale: 0.1 + 0.9 * backOut(p, 2.4) + squash },
      ],
    };
  });
  return (
    <View style={{ width: size, height: size }}>
      <Behind t={t} line={line} scene={scene} size={size} />
      <Animated.View style={[FILL, old]}>
        {from === null ? <Ball level={to} size={size} panels={[]} core="empty" /> : <Ball level={from} size={size} />}
      </Animated.View>
      <Animated.View style={[FILL, { width: size, height: size }, fresh]}>
        <Ball level={to} size={size} />
        <Flash t={t} at={line.land} size={size} />
        <Shine t={t} at={line.land + 330} size={size} />
      </Animated.View>
      <Burst t={t} land={line.land} level={to} size={size} />
    </View>
  );
}

// ------------------------------------------------------------------ C: The climb

const LEVELS: DivisionLevel[] = [1, 2, 3, 4, 5, 6];

function Rung({ t, line, scene, size, level, gap }: Props & { level: DivisionLevel; gap: number }) {
  const start = scene.from ?? 0;
  const to = scene.to;
  const at = (now: number) => {
    "worklet";
    return start + (to - start) * easeInOut(part(now, 300, line.land));
  };
  const badge = useAnimatedStyle(() => {
    const d = level - at(t.value);
    const far = Math.min(1, Math.abs(d));
    const pop = level === to ? 0.12 * bump(part(t.value, line.land - 40, line.land + 320)) : 0;
    return {
      opacity: (1 - 0.55 * far) * (1 - part(Math.abs(d), 1.05, 1.35)),
      transform: [{ translateY: -d * gap }, { scale: 1 - 0.6 * far + pop }],
    };
  });
  const label = useAnimatedStyle(() => {
    const d = level - at(t.value);
    const near = Math.abs(d);
    return { opacity: part(near, 0.7, 1) * (1 - part(near, 1.05, 1.35)), transform: [{ translateY: -d * gap }] };
  });
  const limit = DIVISIONS[level - 1]!.from;
  return (
    <>
      <Animated.View style={[FILL, { width: size, height: size }, badge]}>
        <Ball level={level} size={size} />
        {level === to ? <Flash t={t} at={line.land} size={size} peak={0.7} /> : null}
        {level === to ? <Shine t={t} at={line.land + 330} size={size} /> : null}
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: size * 0.5 + size * 0.2 + 14, top: size / 2 - 20, width: 130, height: 40, justifyContent: "center" }, label]}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{divisionName(level)}</Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textSecondary }}>{limit === null ? "The start" : `From ${limit} Elo`}</Text>
      </Animated.View>
    </>
  );
}

export function Climb(props: Props) {
  const { t, line, scene, size } = props;
  const gap = size * 0.84;
  return (
    <View style={{ width: size, height: size }}>
      <Behind {...props} />
      <View style={{ position: "absolute", left: size / 2 - 1, top: scene.to === 6 ? size / 2 : -size * 0.6, height: scene.to === 6 ? size * 1.1 : size * 2.2, width: 2, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong }} />
      {LEVELS.map((level) => <Rung key={level} {...props} level={level} gap={gap} />)}
      <Burst t={t} land={line.land} level={scene.to} size={size} />
    </View>
  );
}
