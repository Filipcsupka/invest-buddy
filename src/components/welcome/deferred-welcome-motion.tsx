"use client";
import dynamic from "next/dynamic";

const WelcomeMotion = dynamic(() => import("./welcome-motion").then((m) => m.WelcomeMotion), { ssr: false });

export function DeferredWelcomeMotion() {
  return <WelcomeMotion />;
}
