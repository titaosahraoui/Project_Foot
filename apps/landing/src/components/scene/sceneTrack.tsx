import { useFrame } from "@react-three/fiber";
import { createContext, useContext, useRef, type ReactNode, type RefObject } from "react";
import type { Group, Material, Mesh } from "three";
import { sceneWeight } from "@/lib/sceneCamera";
import { useWorld } from "./world";

/** How much of the enclosing scene layer shows right now, 0 to 1. */
const LayerWeightContext = createContext<RefObject<number>>({ current: 1 });

export function useLayerWeight(): RefObject<number> {
  return useContext(LayerWeightContext);
}

type Faded = { material: Material; opacity: number };

/** Every material under `group`, with the opacity it was authored at. */
function collectMaterials(group: Group): Faded[] {
  const found: Faded[] = [];
  group.traverse((object) => {
    const material = (object as Mesh).material as Material | Material[] | undefined;
    if (!material || Array.isArray(material) || object.userData.fadesItself) return;
    material.transparent = true;
    found.push({ material, opacity: material.opacity });
  });
  return found;
}

/**
 * The props that belong to one stop. They fade in as the camera arrives at stop `index` and out as
 * it leaves, and stop rendering in between. A mesh that animates its own opacity sets
 * `userData.fadesItself` and reads `useLayerWeight()` instead.
 */
export function SceneLayer({ index, children }: { index: number; children: ReactNode }) {
  const { track } = useWorld();
  const group = useRef<Group>(null);
  const materials = useRef<Faded[] | null>(null);
  const weight = useRef(0);

  useFrame(() => {
    if (!group.current) return;
    materials.current ??= collectMaterials(group.current);
    weight.current = sceneWeight(track.current, index);
    group.current.visible = weight.current > 0.005;
    for (const faded of materials.current) faded.material.opacity = faded.opacity * weight.current;
  });

  return (
    <LayerWeightContext.Provider value={weight}>
      <group ref={group} visible={false}>
        {children}
      </group>
    </LayerWeightContext.Provider>
  );
}
