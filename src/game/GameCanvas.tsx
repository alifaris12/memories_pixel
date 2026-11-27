import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { HouseScene } from "./HouseScene";
import type { InteractCallback, NearbyCallback, SitCallback, SleepCallback } from "./types";

type Props = {
  onInteract: InteractCallback;
  onNearby: NearbyCallback;
  onSleepChange?: SleepCallback;
  onSitChange?: SitCallback;
};

export default function GameCanvas({ onInteract, onNearby, onSleepChange, onSitChange }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const interactRef = useRef(onInteract);
  const nearbyRef = useRef(onNearby);
  const sleepRef = useRef(onSleepChange);
  const sitRef = useRef(onSitChange);

  useEffect(() => { interactRef.current = onInteract; }, [onInteract]);
  useEffect(() => { nearbyRef.current = onNearby; }, [onNearby]);
  useEffect(() => { sleepRef.current = onSleepChange; }, [onSleepChange]);
  useEffect(() => { sitRef.current = onSitChange; }, [onSitChange]);

  useEffect(() => {
    if (!hostRef.current) return;

    const scene = new HouseScene({
      onInteract: (object) => interactRef.current(object),
      onNearby: (object) => nearbyRef.current(object),
      onSleepChange: (sleeping) => sleepRef.current?.(sleeping),
      onSitChange: (sitting) => sitRef.current?.(sitting),
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      width: 1080,
      height: 740,
      backgroundColor: "#211d29",
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1080,
        height: 740,
      },
      render: {
        pixelArt: true,
        antialias: false,
        roundPixels: true,
      },
      scene: [scene],
    });

    return () => {
      game.destroy(true);
    };
  }, []);

  return <div className="game-canvas-host" ref={hostRef} aria-label="Pixel Memories playable house" />;
}