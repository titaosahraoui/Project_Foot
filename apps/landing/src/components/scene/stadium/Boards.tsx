import { colors, marketing } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  MeshBasicMaterial,
  SRGBColorSpace,
  type BufferGeometry,
} from "three";
import { PITCH } from "@/lib/match/pitch";
import { TIERS } from "@/lib/stadiumRing";
import { SCREEN } from "../sceneLayout";
import { boardTexture, canvas2d, drawMark } from "../textures";
import { useWorld } from "../world";
import { sweep } from "./ringGeometry";

/** Metres of board one copy of the lettering covers, for each metre of height. */
const REPEAT = 1024 / 96;

function ledStrip(offset: number, y: number, height: number): BufferGeometry {
  const geometry = sweep(
    [
      [
        { offset, y, shade: 1 },
        { offset, y: y + height, shade: 1 },
      ],
    ],
    "#ffffff",
  );
  const uv = geometry.getAttribute("uv");
  // A whole number of copies, so the lettering meets itself where the ring closes.
  const metres = uv.getX(uv.count - 1);
  const copies = Math.round(metres / (height * REPEAT));
  for (let index = 0; index < uv.count; index += 1)
    uv.setX(index, (uv.getX(index) / metres) * copies);
  return geometry;
}

/** The LED boards round the Pitch and the ribbon along the upper tier. */
export function Boards() {
  const { match } = useWorld();
  const built = useMemo(() => {
    const near = boardTexture();
    const far = near.clone();
    return {
      near,
      far,
      boards: ledStrip(5, 0.06, 0.95),
      ribbon: ledStrip(TIERS[1].offset - 0.06, TIERS[1].base - 1.55, 1.15),
      bright: new MeshBasicMaterial({
        map: near,
        color: "#e8e8e8",
        toneMapped: false,
      }),
      dim: new MeshBasicMaterial({
        map: far,
        color: "#8a8a8a",
        toneMapped: false,
      }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const resource of Object.values(built)) resource.dispose();
    },
    [built],
  );
  useFrame(() => {
    built.near.offset.x = (match.clock * 0.022) % 1;
    built.far.offset.x = (-match.clock * 0.012) % 1;
  });

  return (
    <>
      <mesh geometry={built.boards} material={built.bright} />
      <mesh geometry={built.ribbon} material={built.dim} />
    </>
  );
}

/** What the big screens show through open play: the mark and the name. */
function screenTexture(): CanvasTexture {
  const width = 1024;
  const height = Math.round((width * SCREEN.height) / SCREEN.width);
  const context = canvas2d(width, height);
  const fill = context.createLinearGradient(0, 0, width, height);
  fill.addColorStop(0, colors.surfaceContainerLow);
  fill.addColorStop(1, colors.bgSunken);
  context.fillStyle = fill;
  context.fillRect(0, 0, width, height);
  drawMark(context, 236, height / 2, 92, colors.brand);
  context.fillStyle = colors.paper;
  context.font = `800 128px ${marketing.fontFamily.display}`;
  context.textBaseline = "middle";
  context.fillText("FOOTCONNECT", 356, height / 2 + 8, 590);
  // The fine grid of an LED wall.
  context.fillStyle = "rgba(0, 0, 0, 0.22)";
  for (let y = 0; y < height; y += 4) context.fillRect(0, y, width, 1);
  const texture = new CanvasTexture(context.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function BigScreens() {
  const texture = useMemo(screenTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const { x, y, width, height } = SCREEN;

  return (
    <>
      {[1, -1].map((end) => (
        <group
          key={end}
          position={[end * x, y, 0]}
          rotation={[0, (-end * Math.PI) / 2, 0]}
        >
          <mesh position={[0, 0, -0.35]}>
            <boxGeometry args={[width + 0.8, height + 0.8, 0.6]} />
            <meshStandardMaterial color="#0b0e0c" roughness={0.6} />
          </mesh>
          <mesh>
            <planeGeometry args={[width, height]} />
            <meshBasicMaterial map={texture} toneMapped={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[(side * width) / 3, height / 2 + 1.2, -0.35]}
            >
              <cylinderGeometry args={[0.12, 0.12, 2.4, 8]} />
              <meshStandardMaterial color={marketing.scene.stadium.steel} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

/** Corner flags, in the home Team's lime. */
export function CornerFlags() {
  return (
    <>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <group
            key={`${x}:${z}`}
            position={[x * PITCH.halfLength, 0, z * PITCH.halfWidth]}
          >
            <mesh position={[0, 0.75, 0]} castShadow>
              <cylinderGeometry args={[0.02, 0.02, 1.5, 8]} />
              <meshStandardMaterial color={colors.paper} />
            </mesh>
            <mesh position={[0.19, 1.34, 0]}>
              <boxGeometry args={[0.38, 0.28, 0.012]} />
              <meshStandardMaterial color={colors.brand} />
            </mesh>
          </group>
        )),
      )}
    </>
  );
}
