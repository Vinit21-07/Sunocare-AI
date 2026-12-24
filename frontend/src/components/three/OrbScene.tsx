import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { MeshDistortMaterial, Sphere, Torus } from "@react-three/drei";
import type * as THREE from "three";

interface AnimatedOrbProps {
  audioLevel: number;
  mouseX: number;
  mouseY: number;
}

function AnimatedOrb({ audioLevel, mouseX, mouseY }: AnimatedOrbProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const boost = Math.min(1, audioLevel / 100);
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * (0.25 + boost * 0.8);
      groupRef.current.rotation.x = mouseY * 0.2;
      groupRef.current.rotation.z = mouseX * 0.15;
      const scale = 1 + boost * 0.18 + Math.sin(t * 1.4) * 0.02;
      groupRef.current.scale.setScalar(scale);
    }
    if (ring1Ref.current) ring1Ref.current.rotation.z += delta * 0.35;
    if (ring2Ref.current) ring2Ref.current.rotation.x -= delta * 0.28;
    if (ring3Ref.current) ring3Ref.current.rotation.y += delta * 0.22;
  });

  return (
    <group ref={groupRef}>
      <Sphere args={[1.15, 48, 48]}>
        <MeshDistortMaterial
          color="#2563eb"
          emissive="#0d9488"
          emissiveIntensity={0.25}
          roughness={0.18}
          metalness={0.25}
          distort={0.28 + Math.min(0.35, audioLevel / 200)}
          speed={1.8}
        />
      </Sphere>

      <Torus ref={ring1Ref} args={[1.65, 0.018, 16, 80]} rotation={[0.9, 0.3, 0]}>
        <meshStandardMaterial color="#38bdf8" roughness={0.2} metalness={0.6} />
      </Torus>
      <Torus ref={ring2Ref} args={[1.9, 0.014, 16, 80]} rotation={[-0.6, 0.8, 0.4]}>
        <meshStandardMaterial color="#2dd4bf" roughness={0.2} metalness={0.6} />
      </Torus>
      <Torus ref={ring3Ref} args={[2.1, 0.012, 16, 80]} rotation={[0.3, -0.5, 1.0]}>
        <meshStandardMaterial color="#93c5fd" roughness={0.2} metalness={0.5} />
      </Torus>

      <Sphere args={[0.14, 16, 16]} position={[1.7, 0.5, 0.4]}>
        <meshPhysicalMaterial color="#e0f2fe" roughness={0.1} transmission={0.5} />
      </Sphere>
      <Sphere args={[0.1, 16, 16]} position={[-1.6, -0.6, 0.5]}>
        <meshPhysicalMaterial color="#ccfbf1" roughness={0.1} transmission={0.5} />
      </Sphere>
    </group>
  );
}

export interface OrbSceneProps {
  audioLevel?: number;
  className?: string;
}

export function OrbScene({ audioLevel = 0, className }: OrbSceneProps) {
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [isVisible, setIsVisible] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        setMouse({ x, y });
      }}
      className={className}
    >
      {isVisible && tabVisible && (
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 5.2], fov: 42 }}
          gl={{ alpha: true, antialias: true }}
        >
          <ambientLight intensity={0.9} />
          <directionalLight position={[4, 5, 4]} intensity={1.4} color="#ffffff" />
          <pointLight position={[-4, -3, 2]} intensity={0.8} color="#2dd4bf" />
          <AnimatedOrb audioLevel={audioLevel} mouseX={mouse.x} mouseY={mouse.y} />
        </Canvas>
      )}
    </div>
  );
}

export default OrbScene;
